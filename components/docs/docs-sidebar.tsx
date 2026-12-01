'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export type DocsSection = {
  section: string
  links: { href: string; label: string }[]
}

/**
 * Barre laterale de la documentation.
 *
 * Elle marque la page courante, ce qu'elle ne faisait pas : sur une doc de
 * huit pages on ne savait pas ou on se trouvait, et le lien actif avait
 * exactement l'allure des autres.
 */
export function DocsSidebar({ sections }: { sections: DocsSection[] }) {
  const ici = usePathname()

  return (
    <nav className="space-y-7 py-8 pl-5 pr-4 lg:pl-8">
      {sections.map((s) => (
        <div key={s.section}>
          <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
            {s.section}
          </p>
          {s.links.map((l) => {
            const actif = ici === l.href
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={actif ? 'page' : undefined}
                className={`-ml-px block border-l-2 py-1.5 pl-3 pr-2 text-[15px] transition-colors ${
                  actif
                    ? 'border-foreground font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
                }`}
              >
                {l.label}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
