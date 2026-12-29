'use client'

import { motion } from 'framer-motion'
import Link from 'next/link'
import { Sparkles, MessageSquare, ShieldCheck, LayoutPanelLeft, Mail, Cpu, Zap } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { GlassCard } from '@/components/ui/glass-card'
import { SectionLayout } from '@/components/patterns/section-layout'
import { SiteHeader } from '@/components/patterns/site-header'
import { SiteFooter } from '@/components/patterns/site-footer'

const CURRENT_ENTRIES = [
  {
    icon: Cpu,
    title: 'MCP servers that use your account',
    desc: 'Connect GitLab, Notion, Linear or Sentry with a Sign in button, in VS Code and JetBrains. GitHub works with an access token. Nexora renews the connection when the service allows it, and tells you what to do when it cannot.',
  },
  {
    icon: Sparkles,
    title: 'More plugins to import skills from',
    desc: 'Plugins hosted in another GitHub repository can now be imported directly. Only the skills a plugin declares are added, with their images and fonts intact.',
  },
  {
    icon: ShieldCheck,
    title: 'Hooks: your own rules, applied every time',
    desc: 'Run your own commands at set moments of the agent’s work: block a file, format after an edit, run the tests before finishing. Hooks that come with a project stay off until you allow them.',
  },
  {
    icon: Cpu,
    title: 'Sub-agents and parallel work',
    desc: 'The agent reads several files at once and can hand a broad search to as many as four read-only sub-agents. Edits still wait their turn, so changes never collide.',
  },
  {
    icon: Zap,
    title: 'Autocomplete works again, everywhere',
    desc: 'Inline suggestions are back in VS Code and JetBrains. Completion requests now use the proper fill-in-the-middle format, a suggestion is kept instead of being thrown away when you keep typing, and the delays were retuned for a hosted model — so suggestions appear while you type rather than after you stop.',
  },
  {
    icon: MessageSquare,
    title: 'A calmer chat panel',
    desc: 'Chat text follows your editor font size instead of staying fixed, the @ and / menus no longer cover your code, and the space they reserve is always released when they close.',
  },
  {
    icon: Cpu,
    title: 'Claude 5.5 across every plan',
    desc: 'Claude Haiku, Sonnet and Opus move to their 5.5 generation, with a 1M-token context window. Haiku 5.5 is now the cheapest model in the catalogue, so it joins the Free plan and becomes the default — your credits last about four times longer than before.',
  },
  {
    icon: LayoutPanelLeft,
    title: 'New pages on the site',
    desc: 'Added Pricing, Documentation, Changelog, About and Contact pages, plus the legal pages (terms, privacy), so the offer and how the product works are easier to find.',
  },
  {
    icon: MessageSquare,
    title: 'Chat and interface improvements',
    desc: 'Ongoing refinements to the chat experience and to the general ergonomics of the site and the dashboard.',
  },
  {
    icon: ShieldCheck,
    title: 'Stability fixes',
    desc: 'Fixes on the API side and in quota handling, for a more dependable day-to-day experience.',
  },
]

export default function ChangelogPageClient() {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <SiteHeader />

      <section className="relative pt-40 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="orb orb-float-2 w-[600px] h-[600px] bg-foreground/[0.03] top-[-10%] right-[-10%]" />
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <motion.div initial={{ opacity: 1, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <Badge variant="primary" className="mb-5">
              <Sparkles className="w-3 h-3" />
              Changelog
            </Badge>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4 text-balance">
              Update log
            </h1>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto">
              Nexora keeps evolving. This log highlights the most notable improvements —
              it is not meant to be an exhaustive history of every change.
            </p>
          </motion.div>
        </div>
      </section>

      <SectionLayout background="default" className="pt-0 sm:pt-0">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Latest updates</span>
            <div className="flex-1 h-px bg-border/60" />
          </div>

          <div className="space-y-4">
            {CURRENT_ENTRIES.map((entry, i) => (
              <motion.div
                key={entry.title}
                initial={{ opacity: 1, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
              >
                <GlassCard variant="hover" className="p-5 flex gap-4">
                  <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center shrink-0">
                    <entry.icon className="w-4.5 h-4.5 text-foreground/70" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm mb-1">{entry.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{entry.desc}</p>
                  </div>
                </GlassCard>
              </motion.div>
            ))}
          </div>

          <div className="mt-10 pt-8 border-t border-border/50 text-center">
            <p className="text-sm text-muted-foreground mb-1">
              This log is deliberately brief and will grow with each release.
            </p>
            <p className="text-sm text-muted-foreground">
              Got an idea, or a bug to report?{' '}
              <Link href="/contact" className="inline-flex items-center gap-1 text-foreground/80 hover:text-foreground underline underline-offset-4">
                <Mail className="w-3.5 h-3.5" />
                Contact us
              </Link>
            </p>
          </div>
        </div>
      </SectionLayout>

      <SiteFooter />
    </div>
  )
}
