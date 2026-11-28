/**
 * Revoquer une clef API.
 *
 * La revocation se faisait depuis le navigateur, en ecrivant directement en
 * base : `supabase.from('api_keys').update({ is_active: false })`. Cela
 * fonctionnait, mais rendait toute trace d'audit falsifiable — un journal
 * ecrit par le client n'est pas un journal, puisque le client peut s'en
 * dispenser. La revocation passe donc par le serveur, qui verifie que la
 * clef appartient bien au demandeur, puis consigne.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { serviceClient } from '@/lib/organizations'
import { adresseUtilisateur, enregistrerAudit } from '@/lib/audit'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const sessionToken = req.headers
    .get('authorization')
    ?.replace(/^Bearer\s+/i, '')
  const userId = sessionToken ? await verifyToken(sessionToken) : null
  if (!userId) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const db = serviceClient()

  // Le filtre sur `user_id` est la seule chose qui empeche de revoquer la
  // clef de quelqu'un d'autre en devinant un identifiant. Il doit rester
  // meme si une politique RLS dit deja la meme chose : cette route emprunte
  // la clef de service, qui contourne RLS.
  const { data: cle } = await db
    .from('api_keys')
    .select('id, key_prefix, name, is_active')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle()

  if (!cle) {
    return NextResponse.json({ error: 'Key not found' }, { status: 404 })
  }
  if (!cle.is_active) {
    // Deja revoquee : repondre OK plutot qu'une erreur. Un double clic ne
    // doit pas afficher d'echec pour une action qui a bien eu lieu.
    return NextResponse.json({ success: true, alreadyRevoked: true })
  }

  const { error } = await db
    .from('api_keys')
    .update({ is_active: false })
    .eq('id', id)
    .eq('user_id', userId)

  if (error) {
    return NextResponse.json(
      { error: 'Could not revoke this key' },
      { status: 500 },
    )
  }

  void (async () => {
    await enregistrerAudit({
      action: 'key.revoked',
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: cle.key_prefix,
      metadata: { name: cle.name },
    })
  })()

  return NextResponse.json({ success: true })
}
