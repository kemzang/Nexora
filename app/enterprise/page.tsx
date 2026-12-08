import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Key, ScrollText, ShieldCheck, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { GlassCard } from '@/components/ui/glass-card'
import { SiteHeader } from '@/components/patterns/site-header'
import { SiteFooter } from '@/components/patterns/site-footer'
import { EnterpriseForm } from './enterprise-client'

export const metadata: Metadata = {
  title: 'Nexora for Enterprise',
  description:
    'Deploy Nexora across your engineering team — contractual SLA, invoice billing, pooled credits and dedicated support.',
}

/*
 * Quatre piliers, deux lignes chacun.
 *
 * Il y en avait huit, empiles sur trois rangees, dont un de cinq lignes. Le
 * formulaire se retrouvait a un ecran et demi du haut de page : un acheteur
 * entreprise arrivait sur un mur de texte avant de voir ce qu'on lui demande
 * de faire. Les huit entrees sont toutes la, regroupees — rien n'a ete
 * retire, le detail se dit en conversation.
 *
 * Ce qui est ecrit ici doit rester VRAI. Il n'y a ni SAML, ni OIDC, ni
 * provisioning : ce qui existe est le rattachement par domaine. Un service
 * securite verifie cette ligne en premier, et s'y faire prendre coute la
 * vente autant que la credibilite. Le mot « SSO » n'apparait donc nulle part
 * en affirmation — seulement dans le formulaire, comme un besoin a exprimer.
 */
const PILIERS = [
  {
    icon: ShieldCheck,
    title: 'Security & zero data retention',
    desc: 'Prompts reach the model through our proxy and are never written to our database or our logs. No copy to retain, to leak, or to hand over.',
  },
  {
    icon: Key,
    title: 'Your own keys, and an audit log',
    desc: 'Bring your Anthropic, Google, DeepSeek or OpenRouter key — billed by your provider, encrypted at rest. Every access change is logged, append-only, exportable.',
  },
  {
    icon: Users,
    title: 'Centralized team control',
    desc: 'Anyone signing up with your domain joins automatically. Pooled credits, per-person usage, and a monthly spend cap so one seat cannot drain the budget.',
  },
  {
    icon: ScrollText,
    title: 'Invoice billing & dedicated SLA',
    desc: 'Annual invoicing, purchase orders and bank transfer — no card. A named contact and a contractual response time when something breaks.',
  },
]

export default function EnterprisePage() {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <SiteHeader />

      <section className="relative pt-28 sm:pt-32 pb-20 overflow-hidden">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="orb orb-float-2 w-[600px] h-[600px] bg-foreground/[0.03] top-[-10%] right-[-10%]" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/*
            55 / 45 des `lg`. En dessous, une seule colonne et le formulaire
            passe sous les piliers : sur un telephone, une carte de
            formulaire a cote d'un texte ne tient pas, et la sticky n'a
            aucun sens sur un ecran plus court que la carte elle-meme.
          */}
          <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-10 lg:gap-14 items-start">
            <div>
              <Badge variant="primary" className="mb-5">
                <ShieldCheck className="w-3 h-3" />
                Enterprise
              </Badge>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4 text-balance">
                Nexora for your whole engineering team
              </h1>
              <p className="text-muted-foreground text-lg mb-10 max-w-xl">
                Beyond the self-serve plans: a contractual SLA, invoice billing, pooled
                credits and a named contact. We shape the terms around how your team
                actually works.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {PILIERS.map((p) => (
                  <GlassCard key={p.title} variant="hover" className="p-5">
                    <div className="w-9 h-9 rounded-xl bg-muted border border-border
                                    flex items-center justify-center mb-3">
                      <p.icon className="w-4 h-4 text-foreground/70" />
                    </div>
                    <h3 className="font-semibold text-sm mb-1.5">{p.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{p.desc}</p>
                  </GlassCard>
                ))}
              </div>

              <p className="text-sm text-muted-foreground mt-8">
                A real person reads every request and replies within one business day.
                No automated sequence, no sales pressure.
              </p>
            </div>

            {/* `top-24` degage la barre de navigation fixe ; sans cette marge
                la carte vient se coller dessous au defilement. */}
            <div className="lg:sticky lg:top-24">
              <EnterpriseForm />
              <p className="text-center text-xs text-muted-foreground/70 mt-5">
                Looking for individual or small team plans?{' '}
                <Link
                  href="/pricing"
                  className="text-foreground/80 hover:text-foreground underline underline-offset-4
                             inline-flex items-center gap-1 transition-colors"
                >
                  View self-serve pricing
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
