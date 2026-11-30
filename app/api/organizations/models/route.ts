/**
 * Modeles autorises pour l'equipe.
 *
 * « Centralised model access », promis par la page entreprise. Une equipe
 * veut pouvoir interdire le modele le plus cher pour tenir son budget, ou
 * restreindre a un fournisseur donne quand sa politique interne l'exige.
 */
import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth-verify'
import { canManageMembers, getUserOrg, orgIdDemande, serviceClient } from '@/lib/organizations'
import { adresseUtilisateur, enregistrerAudit } from '@/lib/audit'
import { getModelsForPlan, MODELS, type ModelId } from '@/lib/models'

export const runtime = 'nodejs'

async function contexte(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return null
  const db = serviceClient()
  const org = await getUserOrg(db, userId, orgIdDemande(req))
  if (!org) return null
  return { db, org, userId }
}

/** Liste des modeles du plan, et ceux que l'equipe autorise aujourd'hui. */
export async function GET(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // Enterprise est le seul plan avec des equipes : la liste de reference est
  // donc la sienne.
  const disponibles = getModelsForPlan('enterprise').map((id) => ({
    id,
    name: MODELS[id].name,
    provider: MODELS[id].provider,
  }))

  return NextResponse.json({
    available: disponibles,
    allowed: ctx.org.allowedModels,
    canEdit: canManageMembers(ctx.org.role),
  })
}

export async function PATCH(req: NextRequest) {
  const ctx = await contexte(req)
  if (!ctx) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { db, org, userId } = ctx
  if (!canManageMembers(org.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const brut = body?.allowed

  // `null` retire la restriction. Un tableau vide est refuse : il
  // interdirait tout et rendrait le produit inutilisable pour l'equipe
  // entiere, sans message comprehensible. Qui veut tout couper suspend
  // l'organisation.
  let allowed: string[] | null = null
  if (brut !== null && brut !== undefined) {
    if (!Array.isArray(brut)) {
      return NextResponse.json({ error: 'Invalid list' }, { status: 400 })
    }
    const connus = new Set(getModelsForPlan('enterprise') as string[])
    const propres = [...new Set(brut.map(String))].filter((id) => connus.has(id))
    if (propres.length === 0) {
      return NextResponse.json(
        { error: 'Pick at least one model, or clear the restriction entirely.' },
        { status: 400 },
      )
    }
    allowed = propres
  }

  const { error } = await db
    .from('organizations')
    .update({ allowed_models: allowed })
    .eq('id', org.orgId)

  if (error) {
    return NextResponse.json({ error: 'Could not save' }, { status: 500 })
  }

  void (async () => {
    await enregistrerAudit({
      action: 'org.models_changed',
      organizationId: org.orgId,
      actorId: userId,
      actorEmail: await adresseUtilisateur(userId),
      target: allowed ? allowed.join(', ') : 'all models',
      metadata: { from: org.allowedModels ?? 'all models', to: allowed ?? 'all models' },
    })
  })()

  return NextResponse.json({ success: true, allowed })
}
