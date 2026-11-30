/**
 * Consultation du journal d'audit d'une organisation.
 *
 * Reservee aux administrateurs et au proprietaire : le journal dit qui a
 * retire qui, et le donner a tous les membres transformerait un outil de
 * controle en outil de surveillance entre collegues.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { canManageMembers, getUserOrg, orgIdDemande, serviceClient } from '@/lib/organizations'

export const runtime = 'nodejs'

/** Plafond dur : une equipe active genere vite des milliers de lignes. */
const MAX_LIGNES = 200

/** Plafond de l'export. On archive, on ne parcourt pas. */
const MAX_EXPORT = 10000

/**
 * Echappement CSV.
 *
 * Les guillemets doublent, et tout champ contenant une virgule, un
 * guillemet ou un saut de ligne est entoure. Sans ca, une adresse ou un
 * libelle contenant une virgule decalerait toutes les colonnes suivantes —
 * et un journal d'audit mal aligne est un journal faux.
 *
 * Le prefixe `'` devant = + - @ neutralise l'injection de formule : un
 * tableur interprete `=cmd(...)` a l'ouverture, et nos champs viennent de
 * donnees saisies par des utilisateurs.
 */
export function champCsv(valeur: string): string {
  let v = valeur ?? ''
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`
  if (/[",\n\r]/.test(v)) v = `"${v.replace(/"/g, '""')}"`
  return v
}

export async function GET(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  const db = serviceClient()
  const org = await getUserOrg(db, userId, orgIdDemande(req))
  if (!org) return NextResponse.json({ error: 'No team' }, { status: 404 })
  if (!canManageMembers(org.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const params = new URL(req.url).searchParams

  /*
   * Export CSV.
   *
   * Un journal qu'on ne peut que regarder a l'ecran ne repond pas a la
   * question d'un auditeur, qui veut le verser dans son propre outil. Le
   * CSV est le format que tout le monde ouvre — tableur, SIEM, script.
   *
   * Plafond bien plus haut que l'affichage : on exporte pour archiver, pas
   * pour parcourir.
   */
  if (params.get('format') === 'csv') {
    const { data, error } = await db
      .from('audit_log')
      .select('created_at, action, actor_email, target, metadata')
      .eq('organization_id', org.orgId)
      .order('created_at', { ascending: false })
      .limit(MAX_EXPORT)

    if (error) {
      return NextResponse.json({ error: 'Could not export the log' }, { status: 500 })
    }

    const lignes = [
      'timestamp,action,actor,target,details',
      ...(data ?? []).map((e) =>
        [
          e.created_at,
          e.action,
          e.actor_email ?? '',
          e.target ?? '',
          JSON.stringify(e.metadata ?? {}),
        ]
          .map(champCsv)
          .join(','),
      ),
    ]

    return new NextResponse(lignes.join('\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="nexora-audit-${org.slug}-${new Date().toISOString().slice(0, 10)}.csv"`,
        // Un journal d'audit ne se met pas en cache, ni chez le client ni
        // chez un intermediaire.
        'Cache-Control': 'no-store',
      },
    })
  }

  const demande = Number(params.get('limit') ?? 50)
  const limite = Math.min(
    MAX_LIGNES,
    Number.isFinite(demande) && demande > 0 ? Math.floor(demande) : 50,
  )

  const { data, error } = await db
    .from('audit_log')
    .select('id, created_at, action, actor_email, target, metadata')
    .eq('organization_id', org.orgId)
    .order('created_at', { ascending: false })
    .limit(limite)

  if (error) {
    return NextResponse.json({ error: 'Could not load the log' }, { status: 500 })
  }

  return NextResponse.json({ entries: data ?? [] })
}
