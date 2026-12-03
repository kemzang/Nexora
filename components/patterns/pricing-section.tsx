'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { Building2, Check, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import { Reveal } from '@/components/ui/reveal'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { PricingCard } from '@/components/patterns/pricing-card'

export interface PricingPlanView {
  key: string
  name: string
  price: string
  period?: string
  features: string[]
  models?: string
  href: string
  popular?: boolean
  ctaText: string
}

export interface PricingSectionLabels {
  individual: string
  team: string
  popular: string
  teamDesc: string
}

interface PricingSectionProps {
  individualPlans: PricingPlanView[]
  enterprisePlan: PricingPlanView
  labels: PricingSectionLabels
  /**
   * Identifiant de la pillule glissante. Deux sections de tarifs sur une meme
   * page doivent en avoir un different, sinon Framer Motion fait voler la
   * pastille de l'une a l'autre.
   */
  layoutId?: string
  className?: string
}

type ViewId = 'individual' | 'team'

/**
 * Section de tarifs avec selecteur en pillule (motif Anthropic).
 *
 * Le contenu est passe en props plutot que lu depuis l'i18n : la landing
 * affiche des libelles traduits, la page Pricing reste en anglais, et les deux
 * partagent pourtant exactement la meme mise en page.
 *
 * Pour ajouter un troisieme onglet (« Max », plans a 100 et 200 $) : ajouter
 * une entree dans `tabs`, une branche de rendu et son contenu. Rien d'autre
 * ne change — le selecteur, l'animation et la mise en page des cartes sont
 * deja generiques.
 */
export function PricingSection({
  individualPlans,
  enterprisePlan,
  labels,
  layoutId = 'pricing-pill',
  className,
}: PricingSectionProps) {
  const [view, setView] = useState<ViewId>('individual')

  const tabs: { id: ViewId; label: string }[] = [
    { id: 'individual', label: labels.individual },
    { id: 'team', label: labels.team },
  ]

  return (
    <Reveal className={cn('w-full', className)}>
      <div className="flex justify-center mb-10">
        <SegmentedControl
          items={tabs}
          value={view}
          onChange={(id) => setView(id as ViewId)}
          layoutId={layoutId}
        />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
        >
          {view === 'individual' ? (
            <IndividualView plans={individualPlans} popularLabel={labels.popular} />
          ) : (
            <TeamView plan={enterprisePlan} teamDesc={labels.teamDesc} />
          )}
        </motion.div>
      </AnimatePresence>
    </Reveal>
  )
}

function IndividualView({
  plans,
  popularLabel,
}: {
  plans: PricingPlanView[]
  popularLabel: string
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch max-w-6xl mx-auto pt-4">
      {plans.map((plan) => (
        <PricingCard
          key={plan.key}
          name={plan.name}
          price={plan.price}
          period={plan.period}
          features={plan.features}
          href={plan.href}
          popular={plan.popular}
          popularLabel={popularLabel}
          models={plan.models}
          ctaText={plan.ctaText}
        />
      ))}
    </div>
  )
}

/**
 * Vue dediee a l'offre Enterprise.
 *
 * Une seule carte large plutot que la meme grille : l'offre se lit comme une
 * proposition (prix par siege, conditions, garanties) et non comme un forfait
 * de plus, ce qui la distingue clairement des plans individuels.
 */
function TeamView({
  plan,
  teamDesc,
}: {
  plan: PricingPlanView
  teamDesc: string
}) {
  return (
    <div className="max-w-4xl mx-auto pt-4">
      <GlassCard
        variant="hover"
        className="relative overflow-hidden card-glow border-brand-animated glow-brand"
      >
        <div className="absolute -top-24 -right-20 w-72 h-72 bg-brand-radial-strong pointer-events-none opacity-70" />

        <div className="relative grid gap-8 lg:grid-cols-[1.05fr_1fr] p-8 sm:p-10">
          <div className="flex flex-col">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-foreground/80">
              <Building2 className="w-3.5 h-3.5" />
              {plan.name}
            </span>

            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="text-4xl sm:text-5xl font-bold tracking-tight">{plan.price}</span>
              {plan.period && <span className="text-muted-foreground text-sm">{plan.period}</span>}
            </div>

            <p className="mt-4 text-base text-muted-foreground leading-relaxed">{teamDesc}</p>

            {plan.models && (
              <p className="mt-3 text-xs text-muted-foreground/70 leading-relaxed">{plan.models}</p>
            )}

            <Link href={plan.href} className="mt-8 block">
              <Button size="lg" className="w-full sm:w-auto px-8">
                {plan.ctaText}
                <ChevronRight className="ml-1 w-4 h-4" />
              </Button>
            </Link>
          </div>

          <div className="lg:border-l lg:border-border/60 lg:pl-8">
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
              {plan.features.map((feature) => (
                <div key={feature} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 shrink-0 mt-0.5 text-brand" />
                  <span className="text-sm text-muted-foreground">{feature}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </GlassCard>
    </div>
  )
}
