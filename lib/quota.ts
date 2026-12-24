import { createClient } from '@supabase/supabase-js'
import { cacheGet, cacheSet } from './upstash-cache'
import type { PlanId } from './models'
import { quotaWindow } from '@/lib/billingWindow'
import { appelsDepuis } from '@/lib/consommation'

// ── Plan + monthly call-count quota ─────────────────────────────────────────
// Same L1 (Map, per-instance) → L2 (Upstash, shared) → L3 (Supabase) pattern
// as getUserPlan/checkMonthlyLimit in
// app/api/proxy/model-proxy/v1/chat/completions/route.ts, generalized to
// count *calls* (not tokens) per user per session_type per month. Backs
// /api/proxy/web and /api/proxy/crawl, which spend real Tavily credits per
// call regardless of token volume.

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const planCache = new Map<string, { plan: PlanId; expiresAt: number }>()
const countCache = new Map<string, { count: number; expiresAt: number }>()

export async function getUserPlan(userId: string): Promise<PlanId> {
  const cached = planCache.get(userId)
  if (cached && cached.expiresAt > Date.now()) return cached.plan

  // Garde de forme : cette clef a longtemps ete partagee avec la fenetre de
  // plan de /chat/completions, qui y ecrivait un objet. Un objet lu ici
  // donnerait `PLANS[objet]` — undefined — et la meme TypeError a l'envers.
  const shared = await cacheGet<PlanId>(`plan:${userId}`)
  if (shared && typeof shared === 'string') {
    planCache.set(userId, { plan: shared, expiresAt: Date.now() + 300_000 })
    return shared
  }

  const { data } = await supabase
    .from('user_subscriptions')
    .select('subscription_plans!inner(slug)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .gt('current_period_end', new Date().toISOString())
    .maybeSingle()
  const plan = ((data?.subscription_plans as any)?.slug as PlanId) || 'free'
  planCache.set(userId, { plan, expiresAt: Date.now() + 300_000 })
  void cacheSet(`plan:${userId}`, plan, 300)
  return plan
}

async function getMonthlyCallCount(userId: string, sessionType: string): Promise<number> {
  const cacheKey = `${sessionType}:${userId}`
  const cached = countCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.count

  const shared = await cacheGet<number>(`callcount:${cacheKey}`)
  if (shared !== null) {
    countCache.set(cacheKey, { count: shared, expiresAt: Date.now() + 60_000 })
    return shared
  }

  // Meme fenetre que les credits, pour que les deux compteurs se remettent a
  // zero ensemble : celle de l'abonnement pour un abonne, l'anniversaire
  // d'inscription sinon.
  const { data: authUser } = await supabase.auth.admin.getUserById(userId)
  const { data: sub } = await supabase
    .from('user_subscriptions')
    .select('current_period_start, current_period_end')
    .eq('user_id', userId)
    .eq('status', 'active')
    .gt('current_period_end', new Date().toISOString())
    .maybeSingle()
  const startOfMonth = quotaWindow({
    createdAt: authUser?.user?.created_at ?? null,
    periodStart: sub?.current_period_start as string | undefined,
    periodEnd: sub?.current_period_end as string | undefined,
  }).start.toISOString()
  // Compte par la base : `data.length` plafonnait a 1 000 lignes, et une
  // limite plus haute ne se declenchait jamais (voir lib/consommation.ts).
  const count = await appelsDepuis(supabase, userId, startOfMonth, sessionType)
  countCache.set(cacheKey, { count, expiresAt: Date.now() + 60_000 })
  void cacheSet(`callcount:${cacheKey}`, count, 60)
  return count
}

/** True once the user has reached their plan's monthly limit for this call type. `limit <= 0` means unlimited. */
export async function isMonthlyCallLimitReached(
  userId: string,
  sessionType: string,
  limit: number,
): Promise<boolean> {
  if (limit <= 0) return false
  const count = await getMonthlyCallCount(userId, sessionType)
  return count >= limit
}

/**
 * Best-effort call record — mirrors recordUsage in model-proxy. Never throws;
 * intentionally omits model_id (usage_sessions.model_id is a UUID FK into
 * ai_models, not a slug — Tavily calls have no corresponding ai_models row).
 */
export async function recordCall(
  userId: string,
  sessionType: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    await supabase.from('usage_sessions').insert({
      user_id: userId,
      started_at: new Date().toISOString(),
      session_type: sessionType,
      tokens_total: 1,
      metadata: metadata ?? null,
    })
  } catch {
    // tracking best-effort — never break the response
  }
}

/**
 * Compteur mensuel TOUS UTILISATEURS CONFONDUS, pour un fournisseur externe.
 *
 * Les limites par utilisateur protegent contre un abus individuel, pas
 * contre l'addition : trente-quatre comptes gratuits epuisant chacun leurs
 * trente recherches suffisent a depasser le millier de credits offerts par
 * Tavily. Au-dela, la consommation devient facturable sans aucun plafond —
 * un robinet ouvert sur un compte personnel.
 *
 * La fenetre est le MOIS CALENDAIRE UTC, pas la fenetre d'abonnement de
 * l'utilisateur : c'est celle du fournisseur qu'il faut suivre, pas la
 * notre.
 */
export async function getGlobalMonthlyCallCount(
  sessionType: string,
): Promise<number> {
  const now = new Date()
  const debutDuMois = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  ).toISOString()

  const cle = `global:${sessionType}:${debutDuMois}`
  const enCache = globalCountCache.get(cle)
  if (enCache && enCache.expiresAt > Date.now()) return enCache.count
  const partage = await cacheGet<number>(`callcount:${cle}`)
  if (typeof partage === 'number') {
    globalCountCache.set(cle, { count: partage, expiresAt: Date.now() + 60_000 })
    return partage
  }

  // `head: true` ne rapatrie aucune ligne : seul le total nous interesse, et
  // il peut se compter en dizaines de milliers.
  const { count } = await supabase
    .from('usage_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('session_type', sessionType)
    .gte('started_at', debutDuMois)

  const total = count ?? 0
  globalCountCache.set(cle, { count: total, expiresAt: Date.now() + 60_000 })
  void cacheSet(`callcount:${cle}`, total, 60)
  return total
}

const globalCountCache = new Map<string, { count: number; expiresAt: number }>()

/**
 * Le service a-t-il atteint son plafond mensuel global ?
 *
 * `limit <= 0` signifie « pas de plafond » — a n'utiliser que si le compte
 * fournisseur est lui-meme bride.
 */
export async function isGlobalCallLimitReached(
  sessionType: string,
  limit: number,
): Promise<boolean> {
  if (limit <= 0) return false
  return (await getGlobalMonthlyCallCount(sessionType)) >= limit
}
