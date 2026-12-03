'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sparkles, Check, FileCode2, CornerDownLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Lang } from '@/lib/i18n/translations'

type TabId = 'agent' | 'autocomplete' | 'cli'

const DICT: Record<Lang, {
  tabs: { agent: string; autocomplete: string; cli: string }
  captions: { agent: string; autocomplete: string; cli: string }
  tabHint: string
}> = {
  fr: {
    tabs: { agent: 'Mode Agent', autocomplete: 'Auto-complétion', cli: 'Terminal CLI' },
    captions: {
      agent: 'Décrivez la tâche : Nexora lit le dépôt, modifie les fichiers et lance les tests.',
      autocomplete: 'Des suggestions qui comprennent votre contexte, acceptées d’une touche.',
      cli: 'L’agent Nexora dans votre terminal — scripts, CI/CD, serveurs distants.',
    },
    tabHint: 'Tab pour accepter',
  },
  en: {
    tabs: { agent: 'Agent Mode', autocomplete: 'Autocomplete', cli: 'CLI Terminal' },
    captions: {
      agent: 'Describe the task: Nexora reads the repo, edits the files and runs the tests.',
      autocomplete: 'Context-aware suggestions, accepted with a single key.',
      cli: 'The Nexora agent in your terminal — scripts, CI/CD, remote servers.',
    },
    tabHint: 'Tab to accept',
  },
  es: {
    tabs: { agent: 'Modo Agente', autocomplete: 'Autocompletado', cli: 'Terminal CLI' },
    captions: {
      agent: 'Describe la tarea: Nexora lee el repositorio, edita los archivos y ejecuta las pruebas.',
      autocomplete: 'Sugerencias que entienden tu contexto, aceptadas con una tecla.',
      cli: 'El agente Nexora en tu terminal — scripts, CI/CD, servidores remotos.',
    },
    tabHint: 'Tab para aceptar',
  },
  pt: {
    tabs: { agent: 'Modo Agente', autocomplete: 'Autocompletar', cli: 'Terminal CLI' },
    captions: {
      agent: 'Descreva a tarefa: o Nexora lê o repositório, edita os arquivos e roda os testes.',
      autocomplete: 'Sugestões que entendem seu contexto, aceitas com uma tecla.',
      cli: 'O agente Nexora no seu terminal — scripts, CI/CD, servidores remotos.',
    },
    tabHint: 'Tab para aceitar',
  },
}

function WindowChrome({ file, tag, icon }: { file: string; tag: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/40">
      <div className="w-3 h-3 rounded-full bg-red-400/70" />
      <div className="w-3 h-3 rounded-full bg-amber-400/70" />
      <div className="w-3 h-3 rounded-full bg-emerald-400/70" />
      <span className="ml-3 text-sm text-muted-foreground font-mono truncate">{file}</span>
      <div className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-md badge-primary shrink-0">
        {icon}
        <span className="text-xs font-medium">{tag}</span>
      </div>
    </div>
  )
}

/** Ligne de code, avec numero et surlignage optionnel. */
function CodeLine({
  n,
  children,
  highlight,
  muted,
}: {
  n: number
  children: React.ReactNode
  highlight?: boolean
  muted?: boolean
}) {
  return (
    <div
      className={cn(
        'flex gap-4 px-4 py-0.5 leading-relaxed',
        highlight && 'bg-brand/10 -mx-0 border-l-2 border-brand',
        muted ? 'text-muted-foreground/45' : 'text-foreground/80',
      )}
    >
      <span className="select-none text-muted-foreground/30 text-xs w-4 text-right shrink-0">{n}</span>
      <span className="whitespace-pre">{children}</span>
    </div>
  )
}

function AgentPanel() {
  return (
    <div className="font-mono text-[13px] py-3">
      <CodeLine n={1}>{'export async function verifyToken(token: string) {'}</CodeLine>
      <CodeLine n={2} highlight>{'  if (!token.startsWith("nxr_")) return null'}</CodeLine>
      <CodeLine n={3}>{'  const payload = decode(token)'}</CodeLine>
      <CodeLine n={4} highlight>{'  return payload.exp > Date.now() ? payload : null'}</CodeLine>
      <CodeLine n={5}>{'}'}</CodeLine>
      <div className="mt-3 px-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground/70">
          <FileCode2 className="w-3.5 h-3.5" /> authService.ts
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
          <Check className="w-3.5 h-3.5" /> validate.ts
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground/70">
          <Check className="w-3.5 h-3.5" /> tests passed
        </span>
      </div>
    </div>
  )
}

function AutocompletePanel() {
  return (
    <div className="font-mono text-[13px] py-3">
      <CodeLine n={1}>{'async function chargeCard(card: Card) {'}</CodeLine>
      <CodeLine n={2}>{'  const result = await stripe.charges.create({'}</CodeLine>
      <CodeLine n={3}>{'    amount: card.amount,'}</CodeLine>
      <div className="flex gap-4 px-4 py-0.5 leading-relaxed bg-brand/10 border-l-2 border-brand">
        <span className="select-none text-muted-foreground/30 text-xs w-4 text-right shrink-0">4</span>
        <span className="whitespace-pre text-muted-foreground/50 italic">
          {"    currency: 'usd',"}
          <span className="caret align-middle" />
        </span>
      </div>
      <CodeLine n={5}>{'    source: card.token,'}</CodeLine>
      <CodeLine n={6}>{'  })'}</CodeLine>
      <CodeLine n={7} muted>{'  return result'}</CodeLine>
      <div className="mt-3 px-4">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground/70">
          <Sparkles className="w-3.5 h-3.5" /> Claude Sonnet
        </span>
      </div>
    </div>
  )
}

function CliPanel() {
  const lines = [
    { t: '$ npm install -g @nexoracoding/cli', kind: 'cmd' },
    { t: '$ nexora "add rate limiting to /login"', kind: 'cmd' },
    { t: 'reading 4 files…', kind: 'out' },
    { t: 'editing middleware.ts…', kind: 'out' },
    { t: 'done in 1.8s', kind: 'ok' },
  ]
  return (
    <div className="font-mono text-[13px] py-3">
      {lines.map((line, i) => (
        <motion.div
          key={line.t}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 * i, duration: 0.25 }}
          className={cn(
            'px-4 py-0.5 whitespace-pre',
            line.kind === 'cmd' && 'text-foreground/85',
            line.kind === 'out' && 'text-muted-foreground/60',
            line.kind === 'ok' && 'text-emerald-400',
          )}
        >
          {line.t}
          {i === lines.length - 1 && <span className="caret align-middle" />}
        </motion.div>
      ))}
    </div>
  )
}

/**
 * Aperçu vivant du produit en tete de page.
 *
 * Trois demonstrations commutables (agent, autocompletion, terminal) au lieu
 * d'une capture figee. Le contenu est du code, donc en anglais dans les quatre
 * langues ; seuls les libelles et les legendes se traduisent.
 */
export function HeroShowcase({ lang }: { lang: Lang }) {
  const t = DICT[lang] ?? DICT.en
  const [tab, setTab] = useState<TabId>('agent')

  const tabs: { id: TabId; label: string }[] = [
    { id: 'agent', label: t.tabs.agent },
    { id: 'autocomplete', label: t.tabs.autocomplete },
    { id: 'cli', label: t.tabs.cli },
  ]

  return (
    <div className="relative w-full max-w-xl mx-auto lg:mx-0">
      <div className="absolute -inset-6 bg-brand-radial-strong rounded-[2rem] blur-2xl opacity-70" />

      <div className="relative rounded-2xl overflow-hidden glass-strong shadow-2xl">
        <div className="flex items-center gap-3 px-3 sm:px-4 py-2.5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-1.5 rounded-full border border-border bg-card/70 p-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  tab === item.id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground/80',
                )}
              >
                {tab === item.id && (
                  <motion.span
                    layoutId="hero-showcase-tab"
                    className="absolute inset-0 rounded-full bg-foreground/[0.08] border border-border"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative z-10 whitespace-nowrap">{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <WindowChrome
          file={tab === 'cli' ? 'zsh' : tab === 'autocomplete' ? 'payment.ts' : 'authService.ts'}
          tag={
            tab === 'agent' ? 'Agent · 3 files' : tab === 'autocomplete' ? t.tabHint : 'nexora cli'
          }
          icon={
            tab === 'cli' ? <CornerDownLeft className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />
          }
        />

        <div className="min-h-[220px] bg-card/30">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              {tab === 'agent' && <AgentPanel />}
              {tab === 'autocomplete' && <AutocompletePanel />}
              {tab === 'cli' && <CliPanel />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <p className="mt-4 text-sm text-muted-foreground/80 text-center lg:text-left px-1">
        {t.captions[tab]}
      </p>
    </div>
  )
}
