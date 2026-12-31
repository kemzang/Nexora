'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { PlatformsSection } from '@/components/platforms-section'
import { useTranslation } from '@/lib/i18n/context'
import { GradientText } from '@/components/ui/gradient-text'
import { Badge } from '@/components/ui/badge'
import { SectionLayout } from '@/components/patterns/section-layout'
import { FeatureCard } from '@/components/patterns/feature-card'
import { PricingSection, type PricingPlanView } from '@/components/patterns/pricing-section'
import { HeroShowcase } from '@/components/patterns/hero-showcase'
import { Marquee } from '@/components/patterns/marquee'
import { Reveal } from '@/components/ui/reveal'
import { SiteHeader } from '@/components/patterns/site-header'
import { SiteFooter } from '@/components/patterns/site-footer'
import { modelesServis, PLANS, type PlanId } from '@/lib/models'
import {
  Sparkles, Zap, Code, TrendingUp, Shield,
  Rocket, Globe, Terminal, Brain, Cpu, Puzzle, ChevronDown, Check, Minus,
} from 'lucide-react'

const featureIcons = [Brain, Zap, Code, TrendingUp, Globe, Shield]

/**
 * Bento : chaque carte occupe une largeur differente sur grand ecran, pour
 * casser la grille reguliere. Les valeurs alternent 4/2 puis 2/4 puis 3/3,
 * ce qui garde chaque rangee complete (6 colonnes).
 */
const BENTO_SPAN = [
  'lg:col-span-4',
  'lg:col-span-2',
  'lg:col-span-2',
  'lg:col-span-4',
  'lg:col-span-3',
  'lg:col-span-3',
]

const EDITORS = [
  'VS Code', 'IntelliJ IDEA', 'PyCharm', 'WebStorm', 'PhpStorm', 'GoLand',
  'Rider', 'CLion', 'RubyMine', 'DataGrip', 'Android Studio',
  'Cursor', 'Windsurf', 'VSCodium',
]

const INDIVIDUAL: PlanId[] = ['free', 'starter', 'pro', 'business']

function FaqItem({ item }: { item: { q: string; a: string } }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-border/50 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-white/[0.03] transition-colors"
      >
        <span className="text-base font-medium text-foreground">{item.q}</span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <p className="px-5 pb-4 text-base text-muted-foreground leading-relaxed border-t border-border/50 pt-3">{item.a}</p>
      )}
    </div>
  )
}

function ComparisonCell({ value }: { value: string }) {
  const positive = /^(oui|yes|sí|sim)$/i.test(value)
  const negative = /^(non|no|não)\b/i.test(value)
  return (
    <span className={`inline-flex items-center gap-1.5 text-base ${positive ? 'text-emerald-400' : negative ? 'text-muted-foreground/50' : 'text-foreground/80'}`}>
      {positive ? <Check className="w-3.5 h-3.5 shrink-0" /> : negative ? <Minus className="w-3.5 h-3.5 shrink-0" /> : null}
      {value}
    </span>
  )
}

function Chip({ children, icon: Icon }: { children: React.ReactNode; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card/60 px-4 py-2.5 text-sm font-medium text-foreground/80 whitespace-nowrap">
      <Icon className="w-4 h-4 text-brand shrink-0" />
      {children}
    </span>
  )
}

export default function HomePage() {
  const { t, lang } = useTranslation()

  const modelNames = modelesServis().map((m) => m.name)

  /*
   * Vue Individuelle : les quatre offres de la grille principale.
   * Les prix viennent de PLANS (source unique), le texte de l'i18n.
   */
  const individualPlans: PricingPlanView[] = INDIVIDUAL.map((key) => ({
    key,
    name: PLANS[key].name,
    price: PLANS[key].priceLabel,
    period: PLANS[key].price > 0 ? `${t.pricing.period} ${t.pricing.taxe}` : undefined,
    features: t.pricing.planFeatures[key] ?? [],
    models: t.pricing.models[key],
    href: key === 'free' ? '/auth/register' : `/checkout?plan=${key}`,
    popular: PLANS[key].popular,
    ctaText: t.pricing.cta[key],
  }))

  const enterprisePlan: PricingPlanView = {
    key: 'enterprise',
    name: PLANS.enterprise.name,
    price: PLANS.enterprise.priceLabel,
    period: `${t.pricing.period} ${t.pricing.taxe}`,
    features: t.pricing.planFeatures.enterprise ?? [],
    models: t.pricing.models.enterprise,
    href: '/enterprise',
    ctaText: t.pricing.cta.enterprise,
  }

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">

      <SiteHeader />

      {/* Heros : une promesse a gauche, le produit en action a droite.
          La lumiere radiale brand pose la signature de couleur. */}
      <section className="relative overflow-hidden pt-28 pb-16 sm:pt-32 sm:pb-20">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="orb orb-float-1 w-[700px] h-[700px] bg-foreground/[0.03] top-[5%] left-[-15%]" />
        <div className="orb orb-float-2 w-[500px] h-[500px] bg-foreground/[0.02] bottom-[10%] right-[-10%]" />

        <div className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8">
          <div className="grid lg:grid-cols-[1.02fr_0.98fr] gap-12 lg:gap-14 items-center">
            <Reveal y={16}>
              <Badge variant="primary" className="gap-2">
                <Brain className="w-4 h-4" />
                {t.hero.badge}
              </Badge>

              <h1 className="mt-5 text-[2.75rem] sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.07]">
                {t.hero.title1}
                <br />
                {t.hero.title2}
                <br />
                <GradientText variant="strong">{t.hero.title3}</GradientText>
              </h1>

              <p className="mt-6 text-lg sm:text-xl text-muted-foreground leading-relaxed max-w-xl">
                {t.hero.desc}
              </p>

              <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3">
                <Link href="/auth/register">
                  <Button size="lg" className="w-full sm:w-auto px-8 h-12 text-base">
                    <Rocket className="mr-2 h-4 w-4" />
                    {t.hero.cta}
                  </Button>
                </Link>
                <Link href="#pricing">
                  <Button size="lg" variant="outline" className="w-full sm:w-auto h-12 px-8 text-base">
                    <Terminal className="mr-2 h-4 w-4" />
                    {t.hero.demo}
                  </Button>
                </Link>
              </div>

              <p className="mt-4 text-base text-muted-foreground/70">{t.hero.note}</p>
            </Reveal>

            <Reveal y={16} delay={80}>
              <HeroShowcase lang={lang} />
            </Reveal>
          </div>
        </div>
      </section>

      {/* Des faits verifiables, pas un compteur d'installations. */}
      <div className="border-y border-border bg-muted/20">
        <div className="max-w-7xl mx-auto px-5 lg:px-8 py-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
            {t.hero.facts.map((fait, i) => (
              <div key={fait.label}>
                {/*
                  Le nombre de modeles vient du catalogue, pas de la
                  traduction : la page se sous-vendait quand le catalogue
                  grandissait sans que rien ne le signale.
                */}
                <div className="text-3xl font-bold tracking-tight font-numeric">
                  {i === 0 ? modelesServis().length : fait.value}
                </div>
                <div className="mt-1 text-base text-muted-foreground">{fait.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bandeau defilant : modeles et editeurs, deux lignes en sens inverse. */}
      <section className="relative py-14 border-b border-border overflow-hidden">
        <div className="max-w-7xl mx-auto px-5 lg:px-8">
          <p className="text-center text-sm uppercase tracking-widest text-muted-foreground mb-8">
            {t.statsSection.poweredBy}
          </p>
        </div>
        <div className="space-y-4">
          <Marquee>
            {modelNames.map((name) => (
              <Chip key={name} icon={Cpu}>{name}</Chip>
            ))}
          </Marquee>
          <Marquee reverse>
            {EDITORS.map((name) => (
              <Chip key={name} icon={Puzzle}>{name}</Chip>
            ))}
          </Marquee>
        </div>
      </section>

      <SectionLayout id="features" background="default">
        <Reveal className="text-center mb-16">
          <Badge variant="primary" className="mb-5">
            <Sparkles className="w-3 h-3" />
            {t.features.badge}
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight mb-4 text-balance">
            {t.features.title}
          </h2>
          <p className="text-muted-foreground text-xl max-w-2xl mx-auto">{t.features.subtitle}</p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
          {t.features.items.map((feature, i) => {
            const Icon = featureIcons[i % featureIcons.length]
            return (
              <Reveal
                key={feature.title}
                delay={i * 60}
                className={`h-full ${BENTO_SPAN[i % BENTO_SPAN.length]}`}
              >
                <FeatureCard icon={Icon} title={feature.title} description={feature.desc} />
              </Reveal>
            )
          })}
        </div>
      </SectionLayout>

      <PlatformsSection lang={lang} />

      <SectionLayout id="pricing" background="default">
        <Reveal className="text-center mb-14">
          <Badge variant="primary" className="mb-5">
            <Sparkles className="w-3 h-3" />
            {t.pricing.badge}
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight mb-4">{t.pricing.title}</h2>
          <p className="text-muted-foreground text-xl max-w-2xl mx-auto">{t.pricing.subtitle}</p>
        </Reveal>

        <PricingSection
          individualPlans={individualPlans}
          enterprisePlan={enterprisePlan}
          labels={{
            individual: t.pricing.tabs.individual,
            team: t.pricing.tabs.team,
            popular: t.pricing.popular,
            teamDesc: t.pricing.teamDesc,
          }}
          layoutId="pricing-pill-home"
        />
      </SectionLayout>

      {/* Comparison vs competitors */}
      <SectionLayout background="muted">
        <Reveal className="text-center mb-12">
          <Badge variant="primary" className="mb-5">
            <Sparkles className="w-3 h-3" />
            {t.comparison.badge}
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight mb-4">{t.comparison.title}</h2>
          <p className="text-muted-foreground text-xl max-w-2xl mx-auto">{t.comparison.subtitle}</p>
        </Reveal>
        <Reveal>
          <div className="max-w-4xl mx-auto overflow-x-auto">
            <table className="w-full text-base border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="text-left px-4 py-3 text-muted-foreground font-medium text-sm uppercase tracking-wide">{t.comparison.feature}</th>
                  <th className="text-left px-4 py-3 font-semibold">Nexora</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground">GitHub Copilot</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Cursor</th>
                </tr>
              </thead>
              <tbody>
                {t.comparison.rows.map((row, ri) => (
                  <tr key={row.label} className={ri % 2 === 0 ? 'bg-white/[0.02]' : ''}>
                    <td className="px-4 py-3 text-muted-foreground border-t border-border/50">{row.label}</td>
                    <td className="px-4 py-3 border-t border-border/50"><ComparisonCell value={row.nexora} /></td>
                    <td className="px-4 py-3 border-t border-border/50"><ComparisonCell value={row.copilot} /></td>
                    <td className="px-4 py-3 border-t border-border/50"><ComparisonCell value={row.cursor} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      </SectionLayout>

      {/* FAQ */}
      <SectionLayout background="default">
        <Reveal className="text-center mb-12">
          <Badge variant="primary" className="mb-5">
            <Sparkles className="w-3 h-3" />
            {t.faq.badge}
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight mb-4">{t.faq.title}</h2>
          <p className="text-muted-foreground text-xl max-w-2xl mx-auto">{t.faq.subtitle}</p>
        </Reveal>
        <div className="max-w-2xl mx-auto space-y-2.5">
          {t.faq.items.map((item, i) => (
            <Reveal key={item.q} delay={i * 40} y={12}>
              <FaqItem item={item} />
            </Reveal>
          ))}
        </div>
      </SectionLayout>

      <SiteFooter />
    </div>
  )
}
