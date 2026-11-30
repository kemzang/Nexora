/**
 * Clefs fournisseur d'une equipe (BYOK).
 *
 * Reservee aux responsables. Le secret entre une fois et ne ressort jamais :
 * seuls les quatre derniers caracteres sont renvoyes, assez pour reconnaitre
 * une clef, inutile pour s'en servir.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { canManageMembers, getUserOrg, orgIdDemande, serviceClient } from '@/lib/organizations'
import { adresseUtilisateur, enregistrerAudit } from '@/lib/audit'
import { chiffrer, estFournisseurByok, quatreDerniers, FOURNISSEURS_BYOK } from '@/lib/byok'
import { oublierClefEquipe } from '@/lib/byok-store'

export const runtime = 'nodejs'

const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })

async function contexte(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return null
  const db = serviceClient()
  const org = await getUserOrg(db, userId, orgIdDemande(req))
  if (!org) return null
  if (!canManageMembers(org.role)) return null
  return { db, org, userId }
}

export async function GET(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return bad('Forbidden', 403)

  const { data } = await ctx.db
    .from('org_provider_keys')
    .select('id, provider, label, last4, created_at')
    .eq('organization_id', ctx.org.orgId)
    .eq('is_active', true)
    .order('provider')

  return NextResponse.json({ providers: FOURNISSEURS_BYOK, keys: data ?? [] })
}

export async function POST(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return bad('Forbidden', 403)
  const { db, org, userId } = ctx

  const body = await req.json().catch(() => null)
  const provider = body?.provider
  const secret = typeof body?.secret === 'string' ? body.secret.trim() : ''
  const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 60) : null

  if (!estFournisseurByok(provider)) return bad('Unknown provider')
  if (secret.length < 16) return bad('That does not look like an API key')

  // Une seule clef active par fournisseur : la precedente est desactivee, pas
  // supprimee. Le journal d'audit doit rester lisible apres une rotation.
  await db
    .from('org_provider_keys')
    .update({ is_active: false })
    .eq('organization_id', org.orgId)
    .eq('provider', provider)
    .eq('is_active', true)

  let secretChiffre: string
  try {
    secretChiffre = chiffrer(secret)
  } catch {
    // BYOK_ENCRYPTION_KEY absente ou mal formee. On refuse plutot que de
    // stocker en clair, et on ne dit pas pourquoi a l'utilisateur.
    console.error('[byok] chiffrement impossible — verifier BYOK_ENCRYPTION_KEY')
    return bad('Could not store this key right now', 503)
  }

  const { error } = await db.from('org_provider_keys').insert({
    organization_id: org.orgId,
    provider,
    label,
    secret_encrypted: secretChiffre,
    last4: quatreDerniers(secret),
    created_by: userId,
  })
  if (error) return bad('Could not store this key', 500)

  await oublierClefEquipe(org.orgId, provider)

  void (async () => {
    await enregistrerAudit({
      action: 'org.key_added',
      organizationId: org.orgId,
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: provider,
      // JAMAIS le secret. nettoyerMetadata le masquerait, mais on ne le lui
      // soumet meme pas.
      metadata: { label, last4: quatreDerniers(secret) },
    })
  })()

  return NextResponse.json({ success: true, last4: quatreDerniers(secret) })
}

export async function DELETE(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return bad('Forbidden', 403)
  const { db, org, userId } = ctx

  const provider = new URL(req.url).searchParams.get('provider')
  if (!estFournisseurByok(provider)) return bad('Unknown provider')

  const { error } = await db
    .from('org_provider_keys')
    .update({ is_active: false })
    .eq('organization_id', org.orgId)
    .eq('provider', provider)
    .eq('is_active', true)
  if (error) return bad('Could not remove this key', 500)

  await oublierClefEquipe(org.orgId, provider)

  void (async () => {
    await enregistrerAudit({
      action: 'org.key_removed',
      organizationId: org.orgId,
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: provider,
    })
  })()

  return NextResponse.json({ success: true })
}
