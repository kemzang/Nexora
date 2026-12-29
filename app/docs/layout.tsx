import type { Metadata } from 'next'
import { DocsHeader } from '@/components/docs/docs-header'
import { DocsSidebar } from '@/components/docs/docs-sidebar'
import { DocsToc } from '@/components/docs/docs-toc'

export const metadata: Metadata = {
  title: 'Documentation — Nexora',
  description: 'Official documentation for the Nexora VS Code extension',
}

const docLinks = [
  {
    section: 'Documentation',
    links: [
      { href: '/docs', label: 'Overview & install' },
    ],
  },
  {
    section: 'Chat',
    links: [
      { href: '/docs/chat/quick-start', label: 'Quick start' },
    ],
  },
  {
    section: 'Autocomplete',
    links: [
      { href: '/docs/autocomplete/quick-start', label: 'Quick start' },
    ],
  },
  {
    section: 'Agent',
    links: [
      { href: '/docs/agent/quick-start', label: 'Quick start' },
    ],
  },
  {
    section: 'Inline edit',
    links: [
      { href: '/docs/edit/quick-start', label: 'Quick start' },
    ],
  },
  {
    section: 'Configure',
    links: [
      { href: '/docs/models', label: 'Models' },
      { href: '/docs/context', label: 'Context: @ and /' },
      { href: '/docs/tools', label: 'Tools and MCP' },
      { href: '/docs/hooks', label: 'Hooks and sub-agents' },
      { href: '/docs/settings', label: 'Settings' },
      { href: '/docs/troubleshooting', label: 'Troubleshooting' },
    ],
  },
  {
    section: 'Guides',
    links: [
      { href: '/docs/guides/codebase-documentation-awareness', label: 'Project documentation' },
      { href: '/docs/guides/skills', label: 'Skills' },
    ],
  },
]

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <DocsHeader />

      {/*
        Pleine largeur, volontairement.
        L'ancienne version enfermait tout dans un `max-w-7xl mx-auto` : sur
        un ecran large, deux bandes vides de part et d'autre pendant que le
        texte restait serre dans une colonne de 42rem. La barre laterale
        colle maintenant au bord gauche et le contenu occupe ce qui reste.
      */}
      <div className="flex">
        <aside className="hidden w-64 shrink-0 border-r border-border/50 md:block">
          <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <DocsSidebar sections={docLinks} />
          </div>
        </aside>

        {/*
          La mesure de lecture reste limitee a 72ch — une ligne de pleine
          largeur d'ecran est illisible, l'oeil perd la ligne suivante — mais
          la colonne est nettement plus large qu'avant et le corps du texte
          passe de 15 a 17 px.
        */}
        <main className="min-w-0 flex-1 px-5 py-10 lg:px-12">
          <div className="mx-auto max-w-[72ch] xl:mx-0">{children}</div>
        </main>

        {/* Sommaire : occupe la bande droite, vide sinon sur grand ecran. */}
        <aside className="hidden w-60 shrink-0 xl:block">
          <DocsToc />
        </aside>
      </div>
    </div>
  )
}
