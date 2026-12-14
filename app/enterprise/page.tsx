import type { Metadata } from 'next'
import { SiteHeader } from '@/components/patterns/site-header'
import { SiteFooter } from '@/components/patterns/site-footer'
import { EnterpriseContenu } from './enterprise-contenu'

export const metadata: Metadata = {
  title: 'Nexora for Enterprise',
  description:
    'Deploy Nexora across your engineering team — contractual SLA, invoice billing, pooled credits and dedicated support.',
}

export default function EnterprisePage() {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      <SiteHeader />

      <section className="relative pt-28 sm:pt-32 pb-20 overflow-clip">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="orb orb-float-2 w-[600px] h-[600px] bg-foreground/[0.03] top-[-10%] right-[-10%]" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <EnterpriseContenu />
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
