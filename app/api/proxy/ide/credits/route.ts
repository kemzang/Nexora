import { NextRequest, NextResponse } from 'next/server'
import { consommationDepuis } from '@/lib/consommation'
import { verifyToken } from '@/lib/auth-verify'
import { createClient } from '@supabase/supabase-js'
import { PLANS, type PlanId } from '@/lib/models'
import { captureServerError } from '@/lib/sentry'
import { quotaWindow } from '@/lib/billingWindow'
import { cacheGet } from '@/lib/upstash-cache'
import { messageBlocage, raisonBlocageGratuit } from '@/lib/machineAccounts'

export const runtime = 'nodejs'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const usageCache = new Map<string, { used: number; plan: PlanId; periodEnd: string | null; periodStart: string | null; createdAt: string | null; email: string | null; expiresAt: number }>()

/**
 * Le meme chiffre que celui qui bloque, calcule de la meme facon que le
 * proxy de chat : le cache partage d'abord, puis la fonction SQL qui somme
 * en base, et seulement en dernier recours les lignes une a une.
 */
async function consommationDuMois(userId: string, depuis: string): Promise<number> {
  const partage = await cacheGet<number>(`usage:${userId}`)
  if (partage !== null) return partage

  return consommationDepuis(supabase, userId, depuis)
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('Authorization')
  const token = authHeader?.replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = await verifyToken(token)
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Cached to avoid hammering Supabase on every call
  const cached = usageCache.get(userId)
  if (cached && cached.expiresAt > Date.now()) {
    return repondre(userId, cached.plan, cached.used, cached.periodEnd, cached.createdAt, cached.periodStart, cached.email)
  }

  // Sans ce try/catch, un hoquet Supabase (reseau, timeout) remontait en 500
  // brut sans log — exactement la meme classe de silence qui a fait croire
  // pendant des mois que la conso etait bloquee a 0 (cf. recordUsage() dans
  // model-proxy/v1/chat/completions/route.ts). Ici on degrade proprement sur
  // le cache perime si dispo, sinon un 503 explicite plutot qu'un crash muet.
  try {
    /*
     * Abonnement et date d'inscription en parallele : l'un ne depend pas de
     * l'autre. En serie, plus la somme de TOUTES les lignes de consommation
     * du mois rapatriees ici, l'appel depassait le delai de l'extension
     * (20 s) sur un compte actif. L'extension rendait alors `null`, et
     * aucune alerte de quota ne s'affichait : ni a 80 %, ni a 90 %, ni a
     * l'epuisement (9 decembre 2026).
     */
    const [abonnement, compte] = await Promise.all([
      supabase
        .from('user_subscriptions')
        .select('current_period_start, current_period_end, subscription_plans!inner(slug)')
        .eq('user_id', userId)
        .eq('status', 'active')
        // Exclut un abonnement expiré → l'utilisateur repasse en Free.
        .gt('current_period_end', new Date().toISOString())
        .maybeSingle(),
      supabase.auth.admin.getUserById(userId),
    ])
    const { data: subscription, error: subError } = abonnement
    if (subError) throw subError

    const plan = ((subscription?.subscription_plans as { slug?: string } | null)?.slug ?? 'free') as PlanId
    const periodEnd = (subscription?.current_period_end as string | undefined) ?? null
    const periodStart = (subscription?.current_period_start as string | undefined) ?? null

    const now = new Date()
    // Meme fenetre que le proxy : celle de l'abonnement pour un abonne,
    // l'anniversaire d'inscription sinon. Les deux doivent s'accorder, sinon
    // le pourcentage affiche ne correspond pas a ce qui bloque l'utilisateur.
    const createdAt = compte.data?.user?.created_at ?? null
    // L'adresse du compte, pour l'afficher dans l'editeur. IntelliJ se
    // connecte en collant une cle, et n'avait jusqu'ici aucun moyen de la
    // connaitre : le menu du compte affichait « Nexora » au lieu d'elle.
    const email = compte.data?.user?.email ?? null
    const startOfMonth = quotaWindow(
      { createdAt, periodStart, periodEnd },
      now,
    ).start.toISOString()

    const used = await consommationDuMois(userId, startOfMonth)

    usageCache.set(userId, { used, plan, periodEnd, periodStart, createdAt, email, expiresAt: Date.now() + 60_000 })

    return repondre(userId, plan, used, periodEnd, createdAt, periodStart, email)
  } catch (error) {
    console.error('[ide/credits] Supabase error:', error)
    captureServerError(error, { route: 'ide/credits', userId })

    // Repli sur le dernier cache connu (meme perime) plutot qu'un 503 sec :
    // mieux vaut un chiffre legerement en retard qu'un ecran d'erreur.
    if (cached) {
      return repondre(userId, cached.plan, cached.used, cached.periodEnd, cached.createdAt, cached.periodStart, cached.email)
    }

    return NextResponse.json(
      { error: 'Failed to load usage — please retry' },
      { status: 503 },
    )
  }
}

/**
 * Le meme verdict que le proxy de chat sur les credits gratuits.
 *
 * Sans lui, un compte gratuit prive de credits (troisieme compte sur une
 * meme machine, adresse jetable, compte jamais connecte depuis l'editeur)
 * lisait « 500 000 credits » sur le tableau de bord et dans l'extension,
 * puis se faisait refuser au premier message.
 */
async function repondre(
  userId: string,
  plan: PlanId,
  used: number,
  periodEnd: string | null,
  createdAt: string | null,
  periodStart: string | null,
  email: string | null,
) {
  let blocage: string | null = null
  let aActiver = false
  if (plan === 'free') {
    try {
      const raison = await raisonBlocageGratuit(supabase, userId)
      blocage = raison ? messageBlocage(raison) : null
      aActiver = raison === 'unlinked'
    } catch {
      blocage = null
    }
  }
  return buildResponse(plan, used, periodEnd, createdAt, periodStart, email, blocage, aActiver)
}

function buildResponse(
  plan: PlanId,
  used: number,
  periodEnd: string | null,
  createdAt: string | null,
  periodStart: string | null,
  email: string | null = null,
  blocage: string | null = null,
  aActiver = false,
) {
  const planConfig = PLANS[plan]
  const limit = planConfig?.tokensPerMonth ?? 1000
  // Bloque : rien a depenser, quel que soit le compteur.
  const remaining = blocage ? 0 : Math.max(0, limit - used)
  const now = new Date()
  // Meme fenetre que le proxy : sans cela, le pourcentage affiche ne
  // correspondrait pas a ce qui bloque reellement l'utilisateur.
  const resetAt = quotaWindow({ createdAt, periodStart, periodEnd }, now).end.toISOString()
  const daysUntilReset = Math.ceil((new Date(resetAt).getTime() - now.getTime()) / 86_400_000)

  // Fin d'abonnement (utile surtout pour les forfaits test à durée limitée).
  const daysUntilExpiry = periodEnd
    ? Math.ceil((new Date(periodEnd).getTime() - now.getTime()) / 86_400_000)
    : null

  return NextResponse.json({
    // CreditStatus fields — required by the extension's getCreditStatus() call
    optedInToFreeTrial: plan === 'free',
    hasCredits: remaining > 0,
    creditBalance: remaining,
    hasPurchasedCredits: plan !== 'free',
    // Nexora-specific extras consumed by UsageSection
    plan,
    planLabel: planConfig?.name ?? 'Free',
    tokensUsed: used,
    tokensLimit: limit,
    tokensRemaining: remaining,
    resetAt,
    daysUntilReset,
    // Expiration de l'abonnement (null si plan sans durée / Free)
    subscriptionEndsAt: periodEnd,
    daysUntilExpiry,
    email,
    // Pourquoi ce compte gratuit n'a pas de credits, ou null.
    freeCreditsBlocked: blocage,
    // Il suffit de se connecter depuis l'editeur. Les autres raisons ne sont
    // pas distinguees : les nommer aiderait a les contourner.
    freeCreditsToActivate: aActiver,
    pctUsed: blocage ? 100 : limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0,
  })
}
