/**
 * Revendication et verification d'un domaine d'equipe.
 *
 * Un domaine verifie fait rejoindre l'organisation a toute personne qui
 * s'inscrit avec une adresse de ce domaine. La preuve passe par un
 * enregistrement TXT que seul le proprietaire de la zone peut publier.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { canManageMembers, getUserOrg, orgIdDemande, serviceClient } from '@/lib/organizations'
import { adresseUtilisateur, enregistrerAudit } from '@/lib/audit'
import {
  domaineVerifie,
  normaliserDomaine,
  nouveauJetonDomaine,
  PREFIXE_TXT,
} from '@/lib/domaines'

export const runtime = 'nodejs'

const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })

async function contexte(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return null
  const db = serviceClient()
  const org = await getUserOrg(db, userId, orgIdDemande(req))
  if (!org || !canManageMembers(org.role)) return null
  return { db, org, userId }
}

export async function GET(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return bad('Forbidden', 403)
  const { data } = await ctx.db
    .from('org_domain_claims')
    .select('id, domain, token, verified_at, created_at')
    .eq('organization_id', ctx.org.orgId)
    .order('created_at', { ascending: false })
  return NextResponse.json({ recordPrefix: PREFIXE_TXT, claims: data ?? [] })
}

/** Revendique un domaine et rend l'enregistrement a publier. */
export async function POST(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return bad('Forbidden', 403)
  const { db, org, userId } = ctx

  const body = await req.json().catch(() => null)
  const domaine = normaliserDomaine(String(body?.domain ?? ''))
  if (!domaine) return bad('That does not look like a domain name')

  const { data: publicDomain } = await db
    .from('public_email_domains')
    .select('domain')
    .eq('domain', domaine)
    .maybeSingle()
  if (publicDomain) {
    return bad(
      `${domaine} is a public email provider. Claiming it would add every new ` +
        `${domaine} signup to your team.`,
      409,
    )
  }

  // Unique en base, mais le dire proprement vaut mieux qu'une erreur 500.
  const { data: deja } = await db
    .from('org_domain_claims')
    .select('organization_id')
    .eq('domain', domaine)
    .maybeSingle()
  if (deja && deja.organization_id !== org.orgId) {
    return bad(`${domaine} is already claimed by another team.`, 409)
  }

  const token = nouveauJetonDomaine()
  const { error } = await db
    .from('org_domain_claims')
    .upsert(
      {
        organization_id: org.orgId,
        domain: domaine,
        token,
        verified_at: null,
        created_by: userId,
      },
      { onConflict: 'domain' },
    )
  if (error) return bad('Could not save this claim', 500)

  void (async () => {
    await enregistrerAudit({
      action: 'org.domain_claimed',
      organizationId: org.orgId,
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: domaine,
    })
  })()

  return NextResponse.json({
    domain: domaine,
    record: { name: `${PREFIXE_TXT}.${domaine}`, type: 'TXT', value: token },
  })
}

/** Relit le DNS et valide si la preuve y est. */
export async function PATCH(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return bad('Forbidden', 403)
  const { db, org, userId } = ctx

  const body = await req.json().catch(() => null)
  const domaine = normaliserDomaine(String(body?.domain ?? ''))
  if (!domaine) return bad('That does not look like a domain name')

  const { data: claim } = await db
    .from('org_domain_claims')
    .select('token, verified_at')
    .eq('organization_id', org.orgId)
    .eq('domain', domaine)
    .maybeSingle()
  if (!claim) return bad('Claim this domain first', 404)
  if (claim.verified_at) return NextResponse.json({ verified: true })

  if (!(await domaineVerifie(domaine, claim.token))) {
    return NextResponse.json(
      {
        verified: false,
        // DNS propagation : dire pourquoi evite le ticket « ca ne marche pas ».
        error:
          'We could not find the TXT record yet. DNS changes can take a few ' +
          'minutes to an hour to appear — try again shortly.',
      },
      { status: 409 },
    )
  }

  await db
    .from('org_domain_claims')
    .update({ verified_at: new Date().toISOString() })
    .eq('organization_id', org.orgId)
    .eq('domain', domaine)

  void (async () => {
    await enregistrerAudit({
      action: 'org.domain_verified',
      organizationId: org.orgId,
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: domaine,
    })
  })()

  return NextResponse.json({ verified: true })
}
