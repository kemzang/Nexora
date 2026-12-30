'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Zap, Key, BarChart3, Star, ArrowRight, Bot, TrendingUp, Clock, CreditCard, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { blocageGratuit, type BlocageGratuit } from '@/lib/blocage-gratuit-client'
import { jaugeCredits } from '@/lib/jauge-credits'
import { useAuth } from '@/hooks/use-auth'
import { PLANS } from '@/lib/models'
import { quotaWindow } from '@/lib/billingWindow'
import { appelsDepuis, consommationDepuis } from '@/lib/consommation'
import Link from 'next/link'
import { useEquipeChoisie, avecEquipe } from '@/hooks/use-equipe-choisie'

interface OverviewSectionProps {
  user: { firstName?: string; lastName?: string }
  onNavigate: (section: string) => void
}

interface DashboardStats {
  tokensTotal: number
  apiKeysCount: number
  monthlyTokens: number
  monthlyRequests: number
  planName: string
  planSlug: string
  renewalDate: string | null
  /** Pourquoi ce compte gratuit n'a pas de credits (verdict du serveur). */
  blocage: BlocageGratuit | null
}

function StatSkeleton() {
  return (
    <Card className="glass">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="skeleton h-3 w-24 rounded" />
          <div className="skeleton w-9 h-9 rounded-xl" />
        </div>
        <div className="skeleton h-7 w-16 rounded mb-2" />
        <div className="skeleton h-3 w-28 rounded" />
      </CardContent>
    </Card>
  )
}

export default function OverviewSection({ user, onNavigate }: OverviewSectionProps) {
  const { user: authUser } = useAuth()
  const [stats, setStats] = useState<DashboardStats>({
    tokensTotal: 1000,
    apiKeysCount: 0,
    monthlyTokens: 0,
    monthlyRequests: 0,
    planName: 'Free',
    planSlug: 'free',
    renewalDate: null,
    blocage: null,
  })
  const [loading, setLoading] = useState(true)
  // L'equipe que l'utilisateur regarde, choisie dans la section Equipe.
  // Vide = son equipe par defaut.
  const [equipe] = useEquipeChoisie()

  useEffect(() => {
    if (authUser?.id) fetchStats(authUser.id)
    // `equipe` en dependance : changer d'equipe dans la section Equipe doit
    // recharger ce qu'on lit ici, sinon l'ecran garde les credits de la
    // precedente.
  }, [authUser?.id, equipe])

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

  async function fetchStats(userId: string) {
    try {

      /*
       * La MEME fenetre que le serveur. Voir SubscriptionSection : compter
       * depuis le 1er du mois pendant que le proxy compte depuis le debut
       * de la periode de facturation faisait afficher un solde plein a un
       * compte deja largement entame.
       */
      const subResult = await supabase
        .from('user_subscriptions')
        .select('current_period_start, current_period_end, subscription_plans(name, slug, tokens_per_month)')
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle()

      const fenetre = quotaWindow({
        periodStart: (subResult.data as any)?.current_period_start ?? null,
        periodEnd: (subResult.data as any)?.current_period_end ?? null,
      })

      const [keysResult, sessionsResult, orgResult, blocageResult] = await Promise.all([
        supabase.from('api_keys').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_active', true),
        // Totaux calcules par la base : une lecture de lignes s'arrete a 1 000
        // (voir lib/consommation.ts).
        Promise.all([
          consommationDepuis(supabase, userId, fenetre.start.toISOString()),
          appelsDepuis(supabase, userId, fenetre.start.toISOString()),
        ]),
        // Le pot commun prime sur le plan personnel, comme cote serveur.
        //
        // Passe par /api/organizations/me et PAS par une lecture directe des
        // tables : RLS est active dessus SANS politique permissive, par
        // conception — le navigateur ne peut rien y lire, tout doit transiter
        // par une route serveur qui verifie le role. Une premiere version
        // interrogeait les tables ici et ne renvoyait jamais rien.
        fetchOrganization(),
        blocageGratuit(),
      ])

      const sub = subResult.data as any
      const plan = sub?.subscription_plans as any
      const [tokensUsed, nombreAppels] = sessionsResult
      const monthlyTokens = tokensUsed
      const monthlyRequests = nombreAppels

      // La route ne rend une organisation que si elle est active : elle
      // appelle getUserOrg, qui filtre deja par isOrgActive (statut et
      // echeance de contrat). Rien a reverifier ici.
      const org = orgResult as Awaited<ReturnType<typeof fetchOrganization>>

      const planName = org ? `${org.name} (team)` : plan?.name || 'Free'
      const planSlug = org ? 'team' : plan?.slug || 'free'
      // Le plafond vient de PLANS (lib/models.ts), PAS de subscription_plans :
      // c'est PLANS que le serveur applique via getEffectiveTokenLimit. La
      // table portait encore 100 000 pour le plan Free quand le code etait
      // passe a 500 000 — l'utilisateur lisait « 100 % consomme » a un
      // cinquieme de son vrai quota.
      const connu = PLANS[(plan?.slug ?? 'free') as keyof typeof PLANS]
      const tokensPerMonth = org
        ? org.credits.limit
        : connu?.tokensPerMonth ?? plan?.tokens_per_month ?? PLANS.free.tokensPerMonth

      // En equipe, la consommation affichee est celle du POT, pas celle de
      // l'utilisateur seul : comparer une conso individuelle a un plafond
      // collectif donnerait un pourcentage faux.
      const consoAffichee = org ? org.credits.used : tokensUsed
      const blocage = planSlug === 'free' ? blocageResult : null

      setStats({
        tokensTotal: tokensPerMonth,
        apiKeysCount: keysResult.count ?? 0,
        monthlyTokens: consoAffichee,
        monthlyRequests,
        planName,
        planSlug,
        renewalDate: sub?.current_period_end ?? null,
        blocage,
      })
    } catch {
      // leave defaults
    } finally {
      setLoading(false)
    }
  }

  const jauge = jaugeCredits({
    limite: stats.tokensTotal,
    utilises: stats.monthlyTokens,
    bloque: !!stats.blocage,
  })
  const usagePercent = jauge.pourcent

  const statCards = [
    {
      // Un gros nombre brut ("4 000 000") en avant donne une impression de
      // trop-beau-pour-être-vrai — le pourcentage restant est ce qui compte
      // pour décider, le détail brut passe en sous-texte (même logique que
      // le badge de l'extension : plan + % d'abord, chiffres au clic).
      label: 'Credits remaining',
      value: stats.blocage
        ? stats.blocage.aActiver
          ? 'To activate'
          : '0%'
        : `${Math.max(0, 100 - usagePercent)}%`,
      sub:
        stats.blocage?.message ??
        `${jauge.restant.toLocaleString('en-US')} of ${stats.tokensTotal.toLocaleString('en-US')} this month`,
      icon: Zap,
      color: 'text-warning',
      bg: 'from-warning-surface to-warning-surface',
      ring: 'ring-warning-border',
    },
    {
      label: 'Active API keys',
      value: stats.apiKeysCount.toString(),
      sub: stats.apiKeysCount === 0 ? 'No key created' : `${stats.apiKeysCount} active key${stats.apiKeysCount > 1 ? 's' : ''}`,
      icon: Key,
      color: 'text-sky-400',
      bg: 'from-sky-500/20 to-sky-500/5',
      ring: 'ring-sky-500/20',
    },
    {
      label: 'Usage this month',
      value: `${usagePercent}%`,
      // En equipe, les jetons sont ceux du pot (tous les membres) alors que
      // le compte de requetes reste celui de l'utilisateur : les accoler
      // laissait croire qu'une seule requete avait produit les jetons de
      // toute l'equipe. On n'annonce donc le nombre de requetes que hors
      // equipe, ou les deux chiffres parlent bien de la meme personne.
      sub:
        stats.planSlug === 'team'
          ? `${stats.monthlyTokens.toLocaleString('en-US')} tokens used by the team`
          : `${stats.monthlyRequests} request${stats.monthlyRequests > 1 ? 's' : ''} · ${stats.monthlyTokens.toLocaleString('en-US')} tokens`,
      icon: BarChart3,
      color: 'text-emerald-400',
      bg: 'from-emerald-500/20 to-emerald-500/5',
      ring: 'ring-emerald-500/20',
    },
    {
      label: 'Current plan',
      value: stats.planName,
      sub: stats.renewalDate
        ? `Renews on ${new Date(stats.renewalDate).toLocaleDateString('en-US')}`
        : 'Free plan',
      icon: Star,
      color: 'text-foreground/70',
      bg: 'from-muted to-muted/50',
      ring: 'ring-border',
    },
  ]

  return (
    <>
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Clock className="w-3 h-3" />
          <span>{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-1.5">
          Welcome back,{' '}
          <span className="gradient-text-strong">{user.firstName || 'there'}</span>
        </h1>
        <p className="text-muted-foreground text-sm">
          Here is a summary of your activity on Nexora.
        </p>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <StatSkeleton key={i} />)
          : statCards.map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
              <Card className="glass group hover:glass-hover transition-all duration-300 cursor-default overflow-hidden">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <p className="text-xs text-muted-foreground uppercase tracking-widest font-semibold">{stat.label}</p>
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${stat.bg} flex items-center justify-center group-hover:scale-110 transition-transform ring-1 ${stat.ring}`}>
                      <stat.icon className={`w-4 h-4 ${stat.color}`} />
                    </div>
                  </div>
                  <p className="text-2xl font-bold tracking-tight text-foreground mb-1">{stat.value}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{stat.sub}</p>
                </CardContent>
              </Card>
            </motion.div>
          ))
        }
      </div>

      {/* Usage bar */}
      {!loading && stats.monthlyTokens > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }} className="mb-8">
          <Card className="glass">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-medium">Monthly quota</span>
                </div>
                <span className="text-xs text-muted-foreground">{stats.monthlyTokens.toLocaleString('en-US')} / {stats.tokensTotal.toLocaleString('en-US')} tokens</span>
              </div>
              <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${usagePercent}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut', delay: 0.3 }}
                  className={`h-full rounded-full ${jauge.alerte ? 'bg-gradient-to-r from-warning-surface to-red-500' : 'bg-primary'}`}
                />
              </div>
              <p className="text-xs text-muted-foreground mt-2">{usagePercent}% used this month</p>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Quick actions + Getting started */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="lg:col-span-2">
          <Card className="glass h-full">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold">Quick actions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    icon: Key,
                    label: 'Create an API key',
                    desc: 'Connect VS Code',
                    color: 'text-foreground/70',
                    bg: 'bg-muted',
                    hover: 'hover:bg-muted hover:border-border',
                    section: 'api-keys',
                  },
                  {
                    icon: CreditCard,
                    label: stats.planSlug === 'free' ? 'Upgrade to Pro' : 'Manage subscription',
                    desc: stats.planSlug === 'free' ? 'Unlock more credits' : 'See your plan',
                    color: 'text-warning',
                    bg: 'bg-warning-surface',
                    hover: 'hover:bg-warning-surface hover:border-warning',
                    section: 'abonnement',
                  },
                  {
                    icon: Bot,
                    label: 'Documentation',
                    desc: 'Guides & tutorials',
                    color: 'text-emerald-400',
                    bg: 'bg-emerald-500/10',
                    hover: 'hover:bg-emerald-500/15 hover:border-emerald-500/30',
                    section: 'aide',
                  },
                ].map(action => (
                  <button
                    key={action.label}
                    onClick={() => onNavigate(action.section)}
                    className={`flex flex-col items-center gap-3 p-5 rounded-xl border border-border/50 bg-card/30 ${action.hover} transition-all group text-center cursor-pointer`}
                  >
                    <div className={`w-11 h-11 ${action.bg} rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform`}>
                      <action.icon className={`w-5 h-5 ${action.color}`} />
                    </div>
                    <div>
                      <p className="font-medium text-sm text-foreground">{action.label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{action.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.38 }}>
          <Card className="glass h-full">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold">Quick start</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { step: 1, title: 'Install the extension', desc: 'Add Nexora to VS Code', done: false },
                { step: 2, title: 'Sign in from the extension', desc: 'Activates your free credits', done: !stats.blocage && (stats.apiKeysCount > 0 || stats.monthlyRequests > 0) },
                { step: 3, title: 'Start coding', desc: 'Use AI in your editor', done: stats.monthlyRequests > 0 },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-3 group">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                    item.done
                      ? 'bg-emerald-500/15 border border-emerald-500/30'
                      : 'bg-muted border-border'
                  }`}>
                    {item.done
                      ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      : <span className="text-foreground/70 text-xs font-bold">{item.step}</span>
                    }
                  </div>
                  <div>
                    <p className={`text-sm font-medium ${item.done ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                </div>
              ))}
              <button onClick={() => onNavigate('aide')} className="w-full mt-2">
                <div className="w-full flex items-center justify-center gap-2 py-2 px-4 rounded-xl border border-border/50 text-muted-foreground hover:text-foreground hover:bg-white/[0.04] transition-all text-sm group">
                  See the full guide
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </>
  )
}
