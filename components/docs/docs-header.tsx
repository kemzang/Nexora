'use client'

import Link from 'next/link'
import { LayoutDashboard } from 'lucide-react'
import { BrandLogo } from '@/components/patterns/brand-logo'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'

/**
 * En-tete de la documentation.
 *
 * Pleine largeur, comme le reste de la doc : l'ancienne version centrait
 * tout dans un `max-w-7xl`, ce qui laissait deux bandes vides sur un ecran
 * large pendant que le texte, lui, etait a l'etroit.
 *
 * Trois zones : marque a gauche, sections au centre, et a droite ce qui
 * concerne le compte — langue, theme, connexion. C'est la disposition de
 * l'en-tete du site, pour qu'on ne change pas de reperes en passant dans la
 * documentation.
 */
const SECTIONS: [string, string][] = [
  ['/docs', 'Overview'],
  ['/docs/chat/quick-start', 'Chat'],
  ['/docs/autocomplete/quick-start', 'Autocomplete'],
  ['/docs/agent/quick-start', 'Agent'],
  ['/docs/guides/skills', 'Guides'],
]

export function DocsHeader() {
  const { user, loading } = useAuth()

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-6 px-5 lg:px-8">
        <Link href="/docs" className="flex items-center gap-2.5 shrink-0">
          <BrandLogo size={28} className="rounded-lg shadow-none" />
          <span className="text-base font-bold tracking-tight">
            Nexora{' '}
            <span className="font-normal text-muted-foreground">Docs</span>
          </span>
        </Link>

        <nav className="mx-auto hidden items-center gap-7 lg:flex">
          {SECTIONS.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="text-[15px] text-foreground/70 transition-colors hover:text-foreground"
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Link
            href="/"
            className="hidden text-[15px] text-foreground/70 transition-colors hover:text-foreground sm:block"
          >
            Back to site
          </Link>
          <span className="hidden h-5 w-px bg-border sm:block" />
          <LanguageSwitcher />
          <ThemeToggle />
          {!loading &&
            (user ? (
              <Link href="/dashboard">
                <Button variant="outline" className="h-9 gap-2 px-3 text-[15px]">
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Button>
              </Link>
            ) : (
              <Link href="/auth/login">
                <Button variant="outline" className="h-9 px-3 text-[15px]">
                  Login
                </Button>
              </Link>
            ))}
        </div>
      </div>
    </header>
  )
}
