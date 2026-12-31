'use client'
'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import { ChevronDown, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { SectionLayout } from '@/components/patterns/section-layout'
import { PageHeader } from '@/components/patterns/page-header'
import { PricingSection, type PricingPlanView } from '@/components/patterns/pricing-section'
import { SiteHeader } from '@/components/patterns/site-header'
import { SiteFooter } from '@/components/patterns/site-footer'
import { PLANS, type PlanId } from '@/lib/models'
import { useTranslation } from '@/lib/i18n/context'

const PLAN_ORDER: PlanId[] = ['free', 'starter', 'pro', 'business', 'enterprise']

/** Offres de la vue Individuelle : Enterprise a son propre onglet. */
const INDIVIDUAL: PlanId[] = ['free', 'starter', 'pro', 'business']

function formatCredits(n: number): string {
  if (n >= 1_000_000) return `${n / 1_000_000}M`
  if (n >= 1_000) return `${n / 1_000}K`
  return String(n)
}

function formatRequests(n: number, unlimited: string): string {
  return n >= 99_999 ? unlimited : n.toLocaleString('en-US')
}

function formatCollaborators(n: number, unlimited: string): string {
  return n >= 99_999 ? unlimited : String(n)
}

function FaqItem({ item }: { item: { q: string; a: string } }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-border/50 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-white/[0.03] transition-colors"
      >
        <span className="text-sm font-medium text-foreground">{item.q}</span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <p className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed border-t border-border/50 pt-3">{item.a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function PricingPageClient() {
  const { t } = useTranslation()

  const individualPlans: PricingPlanView[] = INDIVIDUAL.map((key) => ({
    key,
    name: PLANS[key].name,
    price: PLANS[key].priceLabel,
    period: PLANS[key].price > 0 ? `${t.pricing.period} ${t.pricing.taxe}` : undefined,
    features: t.pricing.planFeatures[key] ?? PLANS[key].features,
    models: t.pricing.models[key] ?? '',
    href: key === 'free' ? '/auth/register' : `/checkout?plan=${key}`,
    popular: PLANS[key].popular,
    ctaText: t.pricing.cta[key] ?? PLANS[key].name,
  }))

  const enterprisePlan: PricingPlanView = {
    key: 'enterprise',
    name: PLANS.enterprise.name,
    price: PLANS.enterprise.priceLabel,
    period: `${t.pricing.period} ${t.pricing.taxe}`,
    features: t.pricing.planFeatures.enterprise ?? PLANS.enterprise.features,
    models: t.pricing.models.enterprise ?? '',
    href: '/enterprise',
    ctaText: t.pricing.cta.enterprise,
  }

  // La FAQ reste en anglais (contenu technique long, pas encore traduit).
  const FAQ: { q: string; a: string }[] = [
    {
      q: 'What happens if I exceed my credit allowance?',
      a: "AI requests are temporarily blocked until your billing period renews. You can upgrade at any time from your dashboard to carry on straight away, without waiting for the renewal.",
    },
    {
      q: 'Can I change plan at any time?',
      a: "Yes. Go to the Subscription section of your dashboard to change whenever you like. A higher plan starts right away; a lower one starts at your next renewal, so you keep what you paid for. You can also turn off automatic renewal there.",
    },
    {
      q: 'Do unused credits roll over to the next month?',
      a: "No. Credits reset at each monthly renewal and do not accumulate from one month to the next.",
    },
    {
      q: 'What exactly is a credit?',
      a: "A credit corresponds to one token consumed, weighted by the relative cost of the model used: a more powerful model (such as Claude Opus) consumes more credits per token than a lighter one (such as DeepSeek V3). Your detailed consumption is visible in your dashboard.",
    },
    {
      q: 'Which payment methods do you accept?',
      a: "Card payments (Visa, Mastercard) through our payment partner Paddle, available worldwide.",
    },
    {
      q: 'Are taxes included in the prices?',
      a: "No. VAT or sales tax depends on your country and is added at checkout. You see the exact total before you pay.",
    },
    {
      q: 'Does the Free plan expire?',
      a: "No — the Free plan stays available for as long as you want, with 500,000 credits every month.",
    },
    {
      q: 'Can I collaborate with my team?',
      a: "Yes, from the Starter plan onwards (2 people in a session). Higher plans allow more collaborators: 5 on Pro, 20 on Business, and an unlimited number on Enterprise.",
    },
    {
      q: 'Does the Enterprise plan include an SLA?',
      a: "The Enterprise plan includes 24/7 support, a contractual SLA, invoice billing and pooled credits across seats — contact our team for the exact terms.",
    },
  ]

  const unlimited = 'Unlimited'

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <SiteHeader />

      <section className="relative pt-40 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="orb orb-float-1 w-[600px] h-[600px] bg-foreground/[0.03] top-[-10%] left-[-10%]" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <motion.div initial={{ opacity: 1, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <Badge variant="primary" className="mb-5">
              <Sparkles className="w-3 h-3" />
              {t.pricing.badge}
            </Badge>
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight mb-4 text-balance">
              {t.pricing.title}
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              {t.pricing.subtitle}
            </p>
          </motion.div>
        </div>
      </section>

      <SectionLayout background="default" className="pt-0 sm:pt-0">
        <PricingSection
          individualPlans={individualPlans}
          enterprisePlan={enterprisePlan}
          labels={{
            individual: t.pricing.tabs.individual,
            team: t.pricing.tabs.team,
            popular: t.pricing.popular,
            teamDesc: t.pricing.teamDesc,
          }}
          layoutId="pricing-pill-page"
        />
      </SectionLayout>

      {/* Comparison table */}
      <SectionLayout background="muted">
        <PageHeader
          badge="Comparison"
          title="At a glance"
          subtitle="The key figures for each plan, side by side."
        />
        <div className="max-w-5xl mx-auto overflow-x-auto">
          <table className="w-full text-sm border-separate border-spacing-0">
            <thead>
              <tr>
                <th className="text-left px-4 py-3 text-muted-foreground font-medium text-xs uppercase tracking-wide">Plan</th>
                {PLAN_ORDER.map(key => (
                  <th key={key} className="text-left px-4 py-3 font-semibold whitespace-nowrap">
                    {PLANS[key].name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: 'Price', render: (k: PlanId) => PLANS[k].price > 0 ? `${PLANS[k].priceLabel}${t.pricing.period} ${t.pricing.taxe}` : 'Free' },
                { label: 'Credits / month', render: (k: PlanId) => formatCredits(PLANS[k].tokensPerMonth) },
                { label: 'Chat requests / day', render: (k: PlanId) => formatRequests(PLANS[k].maxRequestsPerDay, unlimited) },
                { label: 'Max collaborators', render: (k: PlanId) => formatCollaborators(PLANS[k].maxCollaborators, unlimited) },
                { label: 'Models included', render: (k: PlanId) => t.pricing.models[k] ?? '' },
              ].map((row, ri) => (
                <tr key={row.label} className={ri % 2 === 0 ? 'bg-white/[0.02]' : ''}>
                  <td className="px-4 py-3 text-muted-foreground border-t border-border/50">{row.label}</td>
                  {PLAN_ORDER.map(key => (
                    <td key={key} className="px-4 py-3 border-t border-border/50 max-w-[220px]">{row.render(key)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-center text-xs text-muted-foreground/70 mt-6 max-w-2xl mx-auto">
          The Free plan includes 500,000 credits every month. Unlimited autocomplete and advanced models require the Starter plan or above.
        </p>
      </SectionLayout>

      {/* FAQ */}
      <SectionLayout background="default">
        <PageHeader badge="FAQ" title="Frequently asked questions" subtitle="What our users ask us most often." />
        <div className="max-w-2xl mx-auto space-y-2.5">
          {FAQ.map((item, i) => (
            <motion.div key={item.q} initial={{ opacity: 1, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ delay: i * 0.04 }}>
              <FaqItem item={item} />
            </motion.div>
          ))}
        </div>
        <p className="text-center text-sm text-muted-foreground mt-8">
          Any other questions? <Link href="/contact" className="text-foreground/80 hover:text-foreground underline underline-offset-4">Contact us</Link> or browse the <Link href="/docs" className="text-foreground/80 hover:text-foreground underline underline-offset-4">documentation</Link>.
        </p>
      </SectionLayout>

      <SiteFooter />
    </div>
  )
}
