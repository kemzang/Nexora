/**
 * Liste d'adresses autorisees pour une clef API.
 *
 * Une clef `nxr_` donne acces a tous les credits de son porteur. Si elle
 * fuit, la revocation n'agit qu'apres coup ; une liste d'adresses la rend
 * inutilisable ailleurs des le depart.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { serviceClient } from '@/lib/organizations'
import { adresseUtilisateur, enregistrerAudit } from '@/lib/audit'

export const runtime = 'nodejs'

/** Accepte une adresse IPv4/IPv6, avec ou sans prefixe CIDR. */
const FORME = /^[0-9a-fA-F:.]+(\/\d{1,3})?$/

export async function PATCH(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  // `null` retire la restriction. Un tableau vide est refuse : il rendrait la
  // clef inutilisable depuis partout, ce que personne ne veut faire par une
  // case laissee vide — qui veut couper une clef la revoque.
  let ips: string[] | null = null
  const brut = body?.allowedIps
  if (brut !== null && brut !== undefined) {
    if (!Array.isArray(brut)) {
      return NextResponse.json({ error: 'Invalid list' }, { status: 400 })
    }
    const propres = [...new Set(brut.map((x) => String(x).trim()).filter(Boolean))]
    const mauvaise = propres.find((x) => !FORME.test(x))
    if (mauvaise) {
      return NextResponse.json(
        { error: `"${mauvaise}" is not an IP address or CIDR range.` },
        { status: 400 },
      )
    }
    if (propres.length > 0) ips = propres
  }

  const db = serviceClient()
  // Le filtre sur user_id est ce qui empeche de restreindre la clef d'autrui :
  // cette route emprunte la clef de service, qui ignore RLS.
  const { data: cle } = await db
    .from('api_keys')
    .select('id, key_prefix, allowed_ips')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle()
  if (!cle) return NextResponse.json({ error: 'Key not found' }, { status: 404 })

  const { error } = await db
    .from('api_keys')
    .update({ allowed_ips: ips })
    .eq('id', id)
    .eq('user_id', userId)
  if (error) {
    return NextResponse.json({ error: 'Could not save' }, { status: 500 })
  }

  void (async () => {
    await enregistrerAudit({
      action: 'key.ips_changed',
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: cle.key_prefix,
      metadata: { from: cle.allowed_ips ?? 'anywhere', to: ips ?? 'anywhere' },
    })
  })()

  return NextResponse.json({ success: true, allowedIps: ips })
}
