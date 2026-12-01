'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { useTranslation } from '@/lib/i18n/context'
import { useAuth } from '@/hooks/use-auth'
import { Menu, X, LayoutDashboard } from 'lucide-react'
import { BrandLogo } from '@/components/patterns/brand-logo'

/**
 * Barre de navigation globale du site marketing (accueil, tarifs, docs,
 * changelog, légal, contact...). Extraite de la nav historique de la page
 * d'accueil pour être réutilisée sur toutes les pages "premier niveau" afin
 * qu'elles restent accessibles et cohérentes visuellement entre elles.
 *
 * `/docs/*` garde son propre header (sidebar de documentation dédiée) —
 * il n'utilise pas ce composant.
 */
export function SiteHeader() {
  const { t } = useTranslation()
  const { user, loading: authLoading } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const ici = usePathname()

  /**
   * La page courante se signale par une pastille.
   *
   * Rien ne distinguait le lien de la page ouverte des autres : on ne
   * savait pas ou on se trouvait. `/docs` couvre aussi ses sous-pages,
   * sinon l'onglet s'eteindrait des qu'on entre dans un guide.
   */
  const estActif = (href: string) => {
    if (href.startsWith('/#')) return false
    return ici === href || ici.startsWith(href + '/')
  }

  const navLinks: [string, string][] = [
    ['/#features', t.nav.features],
    ['/pricing', t.nav.pricing],
    ['/docs', t.nav.docs],
    // Visible pour TOUT LE MONDE, connecte ou non : « je n'arrive pas a me
    // connecter » est precisement le cas ou exiger une session rendrait le
    // support inatteignable.
    ['/support', t.nav.support],
  ]

  return (
    <nav className="fixed top-0 inset-x-0 z-50 border-b border-border bg-background/70 backdrop-blur-xl">
      {/*
        Pleine largeur, comme la documentation : le `max-w-7xl mx-auto`
        laissait deux bandes vides sur un ecran large, et tassait la
        navigation contre les boutons de compte a droite.
      */}
      <div className="px-5 lg:px-8">
        <div className="grid h-20 grid-cols-[1fr_auto_1fr] items-center gap-6">
          <Link href="/" className="flex items-center gap-3 group">
            <BrandLogo size={36} className="rounded-xl shadow-none" />
            <span className="text-xl font-bold tracking-tight gradient-text-strong">Nexora</span>
          </Link>

          <div className="hidden md:flex items-center justify-center gap-1">
            {navLinks.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                aria-current={estActif(href) ? 'page' : undefined}
                className={`rounded-full px-4 py-2 text-base transition-colors ${
                  estActif(href)
                    ? 'bg-foreground/[0.08] text-foreground font-medium'
                    : 'text-foreground/75 hover:text-foreground hover:bg-foreground/[0.04]'
                }`}
              >
                {label}
              </Link>
            ))}
          </div>

          <div className="hidden md:flex items-center justify-end gap-2">
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
              {!authLoading && (
                user ? (
                  <Link href="/dashboard">
                    <Button variant="outline" className="gap-2 h-10 px-4 text-base">
                      <LayoutDashboard className="w-4 h-4" />
                      Dashboard
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link href="/auth/login">
                      <Button variant="ghost" className="h-10 px-4 text-base text-foreground/75 hover:text-foreground">{t.nav.login}</Button>
                    </Link>
                    <Link href="/auth/register">
                      <Button variant="outline" className="h-10 px-4 text-base">
                        {t.nav.start}
                      </Button>
                    </Link>
                  </>
                )
              )}
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2 md:hidden">
            <LanguageSwitcher compact />
            <ThemeToggle />
            <button onClick={() => setMenuOpen(!menuOpen)} className="p-2 rounded-lg hover:bg-accent transition-colors" aria-label="Menu">
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="md:hidden py-4 border-t border-border space-y-2"
          >
            {navLinks.map(([href, label]) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)} className="block px-2 py-2 text-base text-foreground/75 hover:text-foreground transition-colors">{label}</Link>
            ))}
            <div className="flex gap-2 pt-2">
              {user ? (
                <Link href="/dashboard" className="flex-1">
                  <Button className="w-full" variant="outline" size="sm">
                    <LayoutDashboard className="w-3.5 h-3.5" />Dashboard
                  </Button>
                </Link>
              ) : (
                <>
                  <Link href="/auth/login" className="flex-1"><Button variant="outline" className="w-full" size="sm">{t.nav.login}</Button></Link>
                  <Link href="/auth/register" className="flex-1"><Button className="w-full" variant="outline" size="sm">{t.nav.start}</Button></Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </nav>
  )
}
