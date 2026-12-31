'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Sparkles, Zap, Star, Check, ArrowRight, Crown, Loader2,
  Calendar, RefreshCw, AlertCircle
} from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { blocageGratuit, type BlocageGratuit } from '@/lib/blocage-gratuit-client'
import { jaugeCredits } from '@/lib/jauge-credits'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/components/ui/toast'
import { MODELS, PLANS, type PlanId } from '@/lib/models'
import { quotaWindow } from '@/lib/billingWindow'
import { consommationDepuis } from '@/lib/consommation'
import Link from 'next/link'
import { useEquipeChoisie, avecEquipe } from '@/hooks/use-equipe-choisie'

interface SubscriptionData {
  planName: string
  planSlug: string
  price: number
  tokensPerMonth: number
  tokensUsed: number
  renewalDate: string | null
  status: string
  features: string[]
  cancelAtPeriodEnd: boolean
  /** Pourquoi ce compte gratuit n'a pas de credits (verdict du serveur). */
  blocage?: BlocageGratuit | null
}

/**
 * Une date de prelevement doit etre sans ambiguite : « 12/8/2026 » se lit
 * 8 decembre ou 12 aout selon le pays du lecteur.
 */
function formatRenewal(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/**
 * L'APPARENCE des cartes d'abonnement, et rien d'autre.
 *
 * Le nom, le prix et les avantages viennent de PLANS — la source unique,
 * celle que lisent la page d'accueil et /pricing. Ils etaient recopies
 * ici, et avaient derive : l'ecran annoncait un Enterprise a 80 $ pour
 * 100M de credits, quand l'offre reelle est « a partir de 30 $ » pour
 * 40M par siege. Deux prix pour la meme chose sur le meme site, et
 * celui-ci vendait precisement le volume qu'un commentaire de
 * lib/models.ts dit mettre le plan en perte de 27 $.
 *
 * Dupliquer une donnee de prix, c'est accepter qu'elle devienne fausse.
 */
const PLAN_STYLES: Record<
  string,
  {
    icon: typeof Sparkles
    color: string
    bg: string
    border: string
    activeBorder: string
    badgeColor: string
    popular?: boolean
  }
> = {
  starter: {
    icon: Sparkles,
    color: 'text-sky-400',
    bg: 'from-sky-500/20 to-sky-500/5',
    border: 'hover:border-sky-500/40',
    activeBorder: 'border-sky-500/40',
    badgeColor: 'bg-sky-500/15 text-sky-400 border-sky-500/20',
  },
  pro: {
    icon: Zap,
    color: 'text-warning',
    bg: 'from-warning-surface to-warning-surface',
    border: 'hover:border-warning',
    activeBorder: 'border-warning-border',
    badgeColor: 'bg-warning-surface text-warning border-warning-border',
    popular: true,
  },
  business: {
    icon: Star,
    color: 'text-emerald-400',
    bg: 'from-emerald-500/20 to-emerald-500/5',
    border: 'hover:border-emerald-500/40',
    activeBorder: 'border-emerald-500/40',
    badgeColor: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
  },
  enterprise: {
    icon: Crown,
    color: 'text-foreground/70',
    bg: 'from-muted to-muted/50',
    border: 'hover:border-border',
    activeBorder: 'border-border',
    badgeColor: 'bg-muted text-foreground/70 border-border',
  },
}

/**
 * Les modeles d'un plan, en toutes lettres.
 *
 * Produits a partir du tableau `models`, jamais recopies dans `features` :
 * la prose avait deja derive — le plan gratuit donnait trois modeles et
 * n'en annoncait que deux. Une seule source, pas de divergence possible.
 */
function modelesDuPlan(slug: PlanId): string {
  return PLANS[slug].models.map((m) => MODELS[m].name).join(', ')
}

const UPGRADE_PLANS = (['starter', 'pro', 'business', 'enterprise'] as const).map(
  (slug) => ({
    slug,
    name: PLANS[slug].name,
    price: PLANS[slug].priceLabel,
    features: PLANS[slug].features,
    models: modelesDuPlan(slug),
    ...PLAN_STYLES[slug],
  }),
)

const PLAN_ORDER = ['free', 'starter', 'pro', 'business', 'enterprise']

export default function SubscriptionSection({ onNavigate }: { onNavigate?: (s: string) => void }) {
  const { user, token } = useAuth()
  const [sub, setSub] = useState<SubscriptionData | null>(null)
  const [loading, setLoading] = useState(true)
  // L'equipe que l'utilisateur regarde, choisie dans la section Equipe.
  // Vide = son equipe par defaut.
  const [equipe] = useEquipeChoisie()
  const { showToast } = useToast()
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  // Passage a un forfait inferieur : possible ou non, et deja programme ou non.
  const [changement, setChangement] = useState<{ possible: boolean; prevu: PlanId | null }>({
    possible: false,
    prevu: null,
  })
  const [aConfirmer, setAConfirmer] = useState<PlanId | null>(null)
  // Plans actifs en base qui ne sont pas déjà dans la liste codée en dur
  // (ex. plans de test). Ils s'affichent automatiquement et se masquent dès
  // qu'on passe leur `is_active` à false en base — aucun redéploiement requis.
  const [extraPlans, setExtraPlans] = useState<typeof UPGRADE_PLANS>([])

  useEffect(() => {
    if (user?.id) fetchSubscription(user.id)
    // Voir OverviewSection : le choix d'equipe doit declencher un rechargement.
  }, [user?.id, equipe])

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase
        .from('subscription_plans')
        .select('slug, name, price, features, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })

      const known = new Set([...UPGRADE_PLANS.map((p) => p.slug), 'free'])
      const extras = ((data as any[]) || [])
        .filter((p) => p?.slug && !known.has(p.slug))
        .map((p) => ({
          slug: p.slug,
          name: p.name ?? p.slug,
          price: `$${Number(p.price ?? 0)}`,
          icon: Sparkles,
          color: 'text-zinc-300',
          bg: 'from-zinc-500/20 to-zinc-500/5',
          border: 'hover:border-zinc-500/40',
          activeBorder: 'border-zinc-500/40',
          badgeColor: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/20',
          features: Array.isArray(p.features) ? p.features : [],
        })) as unknown as typeof UPGRADE_PLANS
      setExtraPlans(extras)
    })()
  }, [])

  /** Pot commun de l'equipe, via la route serveur. Null si pas d'equipe. */
  async function fetchOrganization(): Promise<{
    name: string
    seats: number
    credits: { used: number; limit: number; remaining: number }
  } | null> {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) return null
      const res = await fetch(avecEquipe('/api/organizations/me', equipe), {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      if (!res.ok) return null
      const body = await res.json()
      return body.organization ?? null
    } catch {
      return null
    }
  }

  async function fetchSubscription(userId: string) {
    try {
      /*
       * La MEME fenetre que le serveur, et non le mois civil.
       *
       * Cet ecran comptait depuis le 1er du mois pendant que le proxy
       * comptait depuis le debut de la periode de facturation
       * (`getQuotaWindow` -> `quotaWindow`). Pour un abonnement du 8 au 8,
       * le tableau de bord affichait donc « 0 credit consomme » le 1er du
       * mois alors que le serveur en avait deja decompte trois semaines.
       * L'utilisateur voyait un solde plein et se faisait refuser.
       *
       * L'abonnement doit donc etre lu AVANT la consommation : c'est lui
       * qui donne les bornes. Un aller-retour de plus, sur un ecran qu'on
       * ouvre rarement.
       */
      const subResult = (await supabase
        .from('user_subscriptions')
        .select('status, current_period_start, current_period_end, cancel_at_period_end, subscription_plans(name, slug, price, tokens_per_month, features)')
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle()) as any

      const data = subResult.data
      const fenetre = quotaWindow({
        periodStart: data?.current_period_start ?? null,
        periodEnd: data?.current_period_end ?? null,
      })

      const [sessionsResult, orgResult, blocageResult] = await Promise.all([
        // Somme faite par la base : une lecture de lignes s'arrete a 1 000.
        consommationDepuis(supabase, userId, fenetre.start.toISOString()),
        // Le pot commun prime sur le plan personnel, comme cote serveur.
        //
        // Passe par /api/organizations/me et PAS par une lecture directe des
        // tables : RLS est active dessus SANS politique permissive, par
        // conception — le navigateur ne peut rien y lire.
        fetchOrganization(),
        blocageGratuit(),
      ])
      const tokensUsed = sessionsResult

      // Une equipe active prime sur l'abonnement personnel : le proxy facture
      // sur le pot commun, cet ecran doit dire la meme chose. La route ne rend
      // une organisation que si elle est active — getUserOrg filtre deja par
      // statut et echeance de contrat.
      const org = orgResult as Awaited<ReturnType<typeof fetchOrganization>>

      if (org) {
        setSub({
          planName: `${org.name} (team)`,
          planSlug: 'team',
          price: 0,
          tokensPerMonth: org.credits.limit,
          tokensUsed: org.credits.used,
          renewalDate: null,
          status: 'active',
          features: [`${org.seats} seats`, 'Shared pool of credits'],
          cancelAtPeriodEnd: false,
        })
      } else if (data?.subscription_plans) {
        const plan = data.subscription_plans
        // Le plafond vient de PLANS (lib/models.ts), PAS de la table : c'est
        // PLANS que le serveur applique, via getEffectiveTokenLimit. La table
        // portait encore 100 000 pour le plan Free quand le code etait passe a
        // 500 000 — un utilisateur gratuit lisait donc « 100 % consomme » a un
        // cinquieme de son vrai quota, et renoncait avant d'avoir pu juger.
        const connu = PLANS[(plan.slug ?? 'free') as keyof typeof PLANS]
        const tokensPerMonth: number =
          connu?.tokensPerMonth ?? plan.tokens_per_month ?? PLANS.free.tokensPerMonth
        setSub({
          planName: plan.name || 'Free',
          planSlug: plan.slug || 'free',
          price: plan.price || 0,
          tokensPerMonth,
          tokensUsed,
          blocage: plan.slug === 'free' ? blocageResult : null,
          renewalDate: data.current_period_end,
          status: data.status,
          features: Array.isArray(plan.features) ? plan.features : [],
          cancelAtPeriodEnd: !!data.cancel_at_period_end,
        })
      } else {
        // Pas de ligne user_subscriptions active = plan Free. On lit les
        // chiffres depuis PLANS.free (lib/models.ts) plutôt que de les
        // dupliquer ici, pour ne plus jamais désynchroniser cet affichage de
        // la limite réellement appliquée côté serveur (chat/completions).
        const freePlan = PLANS.free
        setSub({
          planName: freePlan.name,
          planSlug: freePlan.id,
          price: freePlan.price,
          tokensPerMonth: freePlan.tokensPerMonth,
          tokensUsed,
          blocage: blocageResult,
          renewalDate: null,
          status: 'active',
          features: freePlan.features,
          cancelAtPeriodEnd: false,
        })
      }
    } catch {
      setSub(null)
    } finally {
      setLoading(false)
    }
  }

  async function callSubscriptionAction(action: 'cancel-subscription' | 'resume-subscription') {
    const res = await fetch(`/api/payments/paddle/${action}`, {
      method: 'POST',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Something went wrong on our side.')
    }
  }

  // Paddle seul sait si un changement attend le prochain prelevement.
  const abonnePayant = !!sub && PLAN_ORDER.indexOf(sub.planSlug) > 0
  useEffect(() => {
    if (!abonnePayant || !token) return
    let parti = false
    fetch('/api/payments/paddle/change-plan', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && !parti) setChangement({ possible: !!d.possible, prevu: d.prevu ?? null })
      })
      .catch(() => undefined)
    return () => {
      parti = true
    }
  }, [abonnePayant, token])

  async function changerDeForfait(plan: PlanId) {
    setCancelling(true)
    try {
      const res = await fetch('/api/payments/paddle/change-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) throw new Error(data.error)
      setChangement({ possible: true, prevu: data.prevu })
      setAConfirmer(null)
      showToast(
        data.prevu
          ? `${PLANS[plan].name} will start at your next renewal.`
          : `You are staying on ${PLANS[plan].name}.`,
        'success',
      )
    } catch (err) {
      showToast((err instanceof Error && err.message) || 'Something went wrong on our side.', 'error')
    } finally {
      setCancelling(false)
    }
  }

  async function handleCancelRenewal() {
    setCancelling(true)
    try {
      await callSubscriptionAction('cancel-subscription')
      setSub((s) => (s ? { ...s, cancelAtPeriodEnd: true } : s))
      setCancelConfirm(false)
      showToast('Automatic renewal is off. You keep access until the date shown.', 'success')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Something went wrong on our side.',
        'error',
      )
    } finally {
      setCancelling(false)
    }
  }

  async function handleResumeRenewal() {
    setCancelling(true)
    try {
      await callSubscriptionAction('resume-subscription')
      setSub((s) => (s ? { ...s, cancelAtPeriodEnd: false } : s))
      showToast('Automatic renewal is back on.', 'success')
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Something went wrong on our side.',
        'error',
      )
    } finally {
      setCancelling(false)
    }
  }

  const currentPlanIdx = PLAN_ORDER.indexOf(sub?.planSlug || 'free')
  const jauge = jaugeCredits({
    limite: sub?.tokensPerMonth ?? 0,
    utilises: sub?.tokensUsed ?? 0,
    bloque: !!sub?.blocage,
  })

  const currentSlug = sub?.planSlug || 'free'
  const prevu = changement.prevu ? PLANS[changement.prevu] : null
  const plusBas = (['starter', 'pro'] as const).filter((p) => PLAN_ORDER.indexOf(p) < currentPlanIdx)
  const plansToShow = [
    // Plans standards : uniquement ceux au-dessus du plan actuel (upgrade).
    ...UPGRADE_PLANS.filter((p) => PLAN_ORDER.indexOf(p.slug) > currentPlanIdx),
    // Plans BDD supplémentaires (test/custom) : toujours visibles, sauf l'actuel.
    ...extraPlans.filter((p) => p.slug !== currentSlug),
  ]

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Subscription</h1>
        <p className="text-muted-foreground text-sm mt-1">Manage your plan and explore the available offers</p>
      </div>

      {/* Current plan card */}
      {loading ? (
        <Card className="glass">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="skeleton w-14 h-14 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-3 w-20 rounded" />
                <div className="skeleton h-6 w-32 rounded" />
              </div>
              <div className="skeleton h-4 w-24 rounded" />
            </div>
          </CardContent>
        </Card>
      ) : sub && (
        <Card className="glass border-border bg-muted/50">
          <CardContent className="p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center">
                  <Zap className="w-7 h-7 text-primary-foreground" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest font-medium mb-1">Current plan</p>
                  <p className="text-2xl font-bold text-foreground">{sub.planName}</p>
                  {sub.planSlug === 'free' ? (
                    <span className="badge-neutral mt-1">Free</span>
                  ) : (
                    <span className="badge-primary mt-1">Active</span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">{sub.price === 0 ? 'Free' : `$${sub.price}`}</p>
                {sub.price > 0 && <p className="text-xs text-muted-foreground">/month + tax</p>}
              </div>
            </div>

            {/* Token usage bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Credits used this month</span>
                <span className="text-foreground font-medium">
                  {sub.blocage
                    ? sub.blocage.aActiver
                      ? 'Not activated yet'
                      : 'Not available'
                    : `${jauge.utilises.toLocaleString('en-US')} / ${sub.tokensPerMonth.toLocaleString('en-US')}`}
                </span>
              </div>
              <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${jauge.pourcent}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
                  className={`h-full rounded-full ${jauge.alerte ? 'bg-gradient-to-r from-warning-surface to-red-500' : 'bg-primary'}`}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {sub.blocage
                    ? sub.blocage.aActiver
                      ? `${sub.tokensPerMonth.toLocaleString('en-US')} free credits waiting for you`
                      : sub.blocage.message
                    : `${jauge.restant.toLocaleString('en-US')} credits remaining`}
                </span>
                {sub.renewalDate && (
                  <span className="flex items-center gap-1">
                    <RefreshCw className="w-3 h-3" />
                    {sub.cancelAtPeriodEnd ? 'Access until' : 'Renews on'} {new Date(sub.renewalDate).toLocaleDateString('en-US')}
                  </span>
                )}
              </div>
            </div>

            {sub.blocage?.aActiver && (
              <div className="mt-4 flex items-center gap-2 text-xs text-foreground bg-muted border border-border rounded-lg px-3 py-2">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {sub.blocage.message}{' '}
                  <Link href="/#platforms" className="underline underline-offset-2">
                    Get Nexora
                  </Link>
                </span>
              </div>
            )}

            {jauge.alerte && (
              <div className="mt-4 flex items-center gap-2 text-xs text-warning bg-warning-surface border border-warning-border rounded-lg px-3 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {jauge.alerte === 'epuise'
                  ? 'You have used all your credits for this month. Consider upgrading.'
                  : 'You are approaching your monthly limit. Consider upgrading.'}
              </div>
            )}

            {sub.planSlug !== 'free' && sub.renewalDate && (
              <div className="mt-4 pt-4 border-t border-border/50">
                {/*
                  Les trois etats partagent le meme cadre.
                  Avant, celui qui annonce une annulation etait un bloc
                  encadre tandis que les deux autres etaient du texte nu
                  flottant : l'action principale ressemblait a un oubli de
                  mise en forme plutot qu'a un bouton.
                */}
                {sub.cancelAtPeriodEnd ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning-border bg-warning-surface px-3.5 py-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0 text-warning mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-warning">
                          Automatic renewal is off
                        </p>
                        <p className="text-xs text-warning mt-0.5">
                          Your {sub.planName} access ends on {formatRenewal(sub.renewalDate)}. You will not be charged.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleResumeRenewal}
                      disabled={cancelling}
                      className="shrink-0 rounded-lg bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.14] disabled:opacity-50"
                    >
                      {cancelling ? 'Reactivating…' : 'Reactivate'}
                    </button>
                  </div>
                ) : cancelConfirm ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/20 bg-red-500/[0.07] px-3.5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        Stop automatic renewal?
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        You keep full access until {formatRenewal(sub.renewalDate)}. Nothing is charged after that.
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => setCancelConfirm(false)}
                        disabled={cancelling}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50"
                      >
                        Keep it
                      </button>
                      <button
                        onClick={handleCancelRenewal}
                        disabled={cancelling}
                        className="rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/25 disabled:opacity-50"
                      >
                        {cancelling ? 'Stopping…' : 'Yes, stop it'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3.5 py-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <RefreshCw className="w-4 h-4 shrink-0 text-muted-foreground mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          Renews automatically
                        </p>
                        {/*
                          Le montant et la date dans la phrase : c'est ce qu'on
                          vient verifier avant de decider, et le chercher
                          ailleurs sur la page etait une raison d'hesiter.
                        */}
                        <p className="text-xs text-muted-foreground mt-0.5">
                          ${prevu?.price ?? sub.price} plus tax will be charged on {formatRenewal(sub.renewalDate)}.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setCancelConfirm(true)}
                      className="shrink-0 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
                    >
                      Cancel renewal
                    </button>
                  </div>
                )}

                {/* Descendre de forfait. Cache quand le renouvellement est
                    coupe : Paddle refuse alors tout changement. */}
                {changement.possible && !sub.cancelAtPeriodEnd && !cancelConfirm && (
                  prevu ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3.5 py-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Calendar className="w-4 h-4 shrink-0 text-muted-foreground mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {prevu.name} starts on {formatRenewal(sub.renewalDate)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            You keep {sub.planName} until then. Nothing is charged today.
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => changerDeForfait(sub.planSlug as PlanId)}
                        disabled={cancelling}
                        className="shrink-0 rounded-lg bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.14] disabled:opacity-50"
                      >
                        {cancelling ? 'Saving…' : `Stay on ${sub.planName}`}
                      </button>
                    </div>
                  ) : aConfirmer ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.04] px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          Switch to {PLANS[aConfirmer].name}?
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          You keep {sub.planName} until {formatRenewal(sub.renewalDate)}, then pay ${PLANS[aConfirmer].price} a month. Nothing is charged today.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          onClick={() => setAConfirmer(null)}
                          disabled={cancelling}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50"
                        >
                          Stay on {sub.planName}
                        </button>
                        <button
                          onClick={() => changerDeForfait(aConfirmer)}
                          disabled={cancelling}
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {cancelling ? 'Saving…' : `Switch to ${PLANS[aConfirmer].name}`}
                        </button>
                      </div>
                    </div>
                  ) : plusBas.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">Need less?</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          A lower plan starts at your next renewal. You keep {sub.planName} until then.
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {plusBas.map((p) => (
                          <button
                            key={p}
                            onClick={() => setAConfirmer(p)}
                            className="rounded-lg border border-border/60 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-white/[0.08]"
                          >
                            Switch to {PLANS[p].name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Upgrade section */}
      {!loading && plansToShow.length > 0 && (
        <div>
          <div className="mb-5">
            <h2 className="text-lg font-semibold">Step up a gear</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Choose the plan that fits your needs</p>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${plansToShow.length >= 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : plansToShow.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-1 max-w-xs'}`}>
            {plansToShow.map((plan, i) => (
              <motion.div
                key={plan.slug}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="relative"
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-semibold shadow-lg">
                    Popular
                  </div>
                )}
                <Card className={`border-border/50 ${plan.border} transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${plan.popular ? `${plan.activeBorder} shadow-amber-500/10` : ''}`}>
                  <CardContent className="p-5 pt-6">
                    <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${plan.bg} flex items-center justify-center mb-4`}>
                      <plan.icon className={`w-5 h-5 ${plan.color}`} />
                    </div>
                    <h3 className="text-base font-bold">{plan.name}</h3>
                    <div className="flex items-baseline gap-0.5 mt-1 mb-4">
                      <span className="text-2xl font-bold">{plan.price}</span>
                      <span className="text-sm text-muted-foreground">/month + tax</span>
                    </div>
                    {plan.models ? (
                      <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-4">
                        {plan.models}
                      </p>
                    ) : null}
                    <ul className="space-y-2 mb-5">
                      {plan.features.map(f => (
                        <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
                          <Check className="w-3.5 h-3.5 text-foreground/70 shrink-0 mt-0.5" />
                          {f}
                        </li>
                      ))}
                    </ul>
                    {/* Enterprise se facture au siege, dix minimum : il
                        passe par le formulaire, pas par la caisse. La page
                        d'accueil le faisait deja, cet ecran non. */}
                    <Link
                      href={
                        plan.slug === 'enterprise'
                          ? '/enterprise'
                          : `/checkout?plan=${plan.slug}`
                      }
                    >
                      <Button className={`w-full text-sm ${
                        plan.popular
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white shadow-md shadow-amber-500/20'
                          : 'bg-primary text-primary-foreground'
                      }`}>
                        {plan.slug === 'enterprise'
                          ? 'Contact us'
                          : `Upgrade to ${plan.name}`}
                        <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Already on highest plan */}
      {!loading && sub && sub.planSlug === 'enterprise' && (
        <Card className="glass border-border bg-muted/50">
          <CardContent className="p-6 text-center">
            <Crown className="w-10 h-10 text-foreground/70 mx-auto mb-3" />
            <h3 className="font-bold text-lg mb-1">You are on the Enterprise plan</h3>
            <p className="text-muted-foreground text-sm">You have access to every Nexora feature.</p>
          </CardContent>
        </Card>
      )}
    </motion.div>
  )
}
