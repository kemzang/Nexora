/**
 * Consultation du journal d'audit d'une organisation.
 *
 * Reservee aux administrateurs et au proprietaire : le journal dit qui a
 * retire qui, et le donner a tous les membres transformerait un outil de
 * controle en outil de surveillance entre collegues.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { canManageMembers, getUserOrg, serviceClient } from '@/lib/organizations'

export const runtime = 'nodejs'

/** Plafond dur : une equipe active genere vite des milliers de lignes. */
const MAX_LIGNES = 200

export async function GET(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  const db = serviceClient()
  const org = await getUserOrg(db, userId)
  if (!org) return NextResponse.json({ error: 'No team' }, { status: 404 })
  if (!canManageMembers(org.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const demande = Number(new URL(req.url).searchParams.get('limit') ?? 50)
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
