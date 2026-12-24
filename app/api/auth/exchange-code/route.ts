import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { generateApiKey, apiKeyExpiresAt } from '@/lib/api-keys'
import { linkAccountToMachine } from '@/lib/machineAccounts'
import { empreinteAppareil } from '@/lib/cle-appareil'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

async function sha256(text: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(text)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function POST(req: NextRequest) {
  try {
    const { code, state, machineId, client } = await req.json()
    
    if (!code) {
      return NextResponse.json({ error: 'Code requis' }, { status: 400 })
    }

    const codeHash = await sha256(code)
    const { data: authCodeData, error: codeError } = await supabase
      .from('api_keys')
      .select('user_id, expires_at, is_active')
      .eq('key_hash', codeHash)
      .eq('is_active', true)
      .single()

    if (codeError || !authCodeData) {
      return NextResponse.json({ error: 'Code invalide ou expiré' }, { status: 400 })
    }

    if (new Date(authCodeData.expires_at) < new Date()) {
      return NextResponse.json({ error: 'Code expiré' }, { status: 400 })
    }

    // Désactiver le code (usage unique)
    await supabase.from('api_keys').update({ is_active: false }).eq('key_hash', codeHash)

    // Lie le compte a la machine qui l'active. Au-dela de deux comptes par
    // machine, les suivants perdent le quota gratuit — sans quoi il suffisait
    // d'une adresse jetable de plus pour relancer 100 000 credits a nos frais.
    // Un echec ici ne doit jamais empecher la connexion.
    try {
      await linkAccountToMachine(authCodeData.user_id, machineId)
    } catch (e) {
      console.error('[exchange-code] machine link failed', e)
    }

    // Générer le token d'accès (CSPRNG, 160 bits d'entropie réelle)
    const accessToken = generateApiKey()

    /*
     * Une clef par APPAREIL (outil + machine), plus une par compte.
     *
     * On supprimait ici toutes les clefs de connexion du compte : se
     * connecter au CLI deconnectait l'extension, un second ordinateur
     * deconnectait le premier, cinq minutes plus tard (expiration du cache
     * de jetons). Voir lib/cle-appareil.ts.
     *
     * On ne remplace donc que la clef du meme appareil. Un client sans
     * identifiant de machine (CLI anterieurs a ce correctif) ne remplace
     * rien : mieux vaut une clef de trop qu'une session coupee chez
     * quelqu'un d'autre. L'accumulation reste bornee : les clefs expirees
     * sont purgees a chaque connexion, et une clef inutilisee expire.
     */
    const appareil = empreinteAppareil(machineId, client)
    if (appareil) {
      await supabase
        .from('api_keys')
        .delete()
        .eq('user_id', authCodeData.user_id)
        .eq('name', 'Extension VS Code')
        .contains('permissions', { appareil })
    }
    await supabase
      .from('api_keys')
      .delete()
      .eq('user_id', authCodeData.user_id)
      .eq('name', 'Extension VS Code')
      .lt('expires_at', new Date().toISOString())

    const { error: tokenError } = await supabase
      .from('api_keys')
      .insert({
        user_id: authCodeData.user_id,
        name: 'Extension VS Code',
        key_prefix: accessToken.slice(0, 10),
        key_hash: await sha256(accessToken),
        permissions: {
          chat: true,
          completion: true,
          generation: true,
          ...(appareil ? { appareil } : {}),
        },
        rate_limit_per_minute: 60,
        is_active: true,
        expires_at: apiKeyExpiresAt(),
      })

    if (tokenError) {
      return NextResponse.json({ error: 'Erreur création token' }, { status: 500 })
    }

    // L'adresse vient du compte d'authentification : sans elle, l'extension
    // affichait un faux « user@nexora.ai » sous le nom (24 décembre 2026).
    const [{ data: userData }, { data: compte }] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('display_name')
        .eq('id', authCodeData.user_id)
        .single(),
      supabase.auth.admin.getUserById(authCodeData.user_id),
    ])
    const email = compte?.user?.email ?? undefined

    return NextResponse.json({ 
      success: true, 
      access_token: accessToken,
      token_type: 'Bearer',
      user: {
        id: authCodeData.user_id,
        name: userData?.display_name || email?.split('@')[0] || 'Utilisateur',
        email,
      },
      state 
    })
  } catch (err) {
    console.error('Exchange code error:', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
