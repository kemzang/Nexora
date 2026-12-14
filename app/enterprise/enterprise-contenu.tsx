'use client'

import Link from 'next/link'
import { ArrowRight, Key, ScrollText, ShieldCheck, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { GlassCard } from '@/components/ui/glass-card'
import { useTranslation } from '@/lib/i18n/context'
import { EnterpriseForm } from './enterprise-client'
import { TEXTES } from './textes'

/*
 * Quatre piliers, pas huit : le formulaire se retrouvait a un ecran et demi
 * du haut de page. Les textes, et la regle qui leur interdit de promettre ce
 * qui n'existe pas, sont dans `textes.ts`.
 */
const PILIERS = [
  { id: 'securite', icon: ShieldCheck },
  { id: 'clefs', icon: Key },
  { id: 'equipe', icon: Users },
  { id: 'facture', icon: ScrollText },
] as const

export function EnterpriseContenu() {
  const { lang } = useTranslation()
  const t = TEXTES[lang]

  return (
    <>
      <header className="mb-10 lg:mb-12">
        <Badge variant="primary" className="mb-5">
          <ShieldCheck className="w-3 h-3" />
          {t.badge}
        </Badge>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight mb-4 text-balance">
          {t.titre}
        </h1>
        <p className="text-muted-foreground text-lg max-w-3xl">
          {t.intro}
        </p>
      </header>

      {/*
        55 / 45 des `lg`, une seule colonne en dessous. Les deux colonnes
        partent de la meme ligne et finissent sur la meme : le formulaire
        s'etire a la hauteur des piliers.

        A l'etape 2 il devient bien plus long qu'eux : ce sont donc les
        piliers qui restent a l'ecran au defilement. Cela exige
        `overflow-clip` sur la section, jamais `overflow-hidden` : ce
        dernier cree une zone de defilement, et la colonne collante se
        retrouvait poussee de 96 px vers le bas, hors alignement.
      */}
      <div className="grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-10 lg:gap-8">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PILIERS.map(({ id, icon: Icon }) => (
              <GlassCard key={id} variant="hover" className="p-5">
                <div className="w-9 h-9 rounded-xl bg-muted border border-border
                                flex items-center justify-center mb-3">
                  <Icon className="w-4 h-4 text-foreground/70" />
                </div>
                <h3 className="font-semibold text-sm mb-1.5">{t.piliers[id].titre}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{t.piliers[id].desc}</p>
              </GlassCard>
            ))}
          </div>

          <p className="text-sm text-muted-foreground mt-5">
            {t.reponse}
          </p>
        </div>

        <div className="flex flex-col">
          <EnterpriseForm />
          <p className="text-center text-sm text-muted-foreground mt-5">
            {t.libreService}{' '}
            <Link
              href="/pricing"
              className="text-foreground/80 hover:text-foreground underline underline-offset-4
                         inline-flex items-center gap-1 transition-colors"
            >
              {t.voirTarifs}
              <ArrowRight className="w-3 h-3" />
            </Link>
          </p>
        </div>
      </div>
    </>
  )
}
