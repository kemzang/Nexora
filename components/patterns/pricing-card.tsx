'use client'

import Link from 'next/link'
import { Check, ChevronRight, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GlassCard } from '@/components/ui/glass-card'
import { Button } from '@/components/ui/button'

interface PricingCardProps {
  name: string
  price: string
  period?: string
  features: string[]
  href: string
  popular?: boolean
  popularLabel?: string
  models?: string
  ctaText: string
  className?: string
}

/**
 * Carte d'un plan.
 *
 * Trois exigences structurent le rendu :
 *  - meme hauteur pour toutes les cartes (h-full + colonne flex) ;
 *  - le bouton d'action aligne tout en bas, quelle que soit la longueur de la
 *    liste d'avantages (`flex-1` sur la liste, `justify-between` implicite) ;
 *  - le plan mis en avant se distingue UNIQUEMENT par la bordure lumineuse, le
 *    halo et le badge — pas par un decalage vertical, qui casserait
 *    l'alignement recherche.
 *
 * Le badge est pose sur le conteneur externe et non dans la carte : GlassCard
 * porte `overflow-hidden` pour respecter ses coins arrondis, ce qui rognerait
 * un badge debordant vers le haut.
 */
export function PricingCard({
  name,
  price,
  period,
  features,
  href,
  popular = false,
  popularLabel,
  models,
  ctaText,
  className,
}: PricingCardProps) {
  return (
    <div className="relative h-full">
      {popular && popularLabel && (
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20">
          <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-[var(--brand-2)] via-[var(--brand)] to-[var(--brand-3)] text-brand-foreground text-xs font-semibold px-3.5 py-1 rounded-full shadow-lg whitespace-nowrap">
            <Star className="w-3 h-3" />
            {popularLabel}
          </span>
        </div>
      )}

      <GlassCard
        variant="hover"
        className={cn(
          'h-full relative flex flex-col card-glow',
          popular ? 'border-brand-animated glow-brand' : '',
          className,
        )}
      >
        <div className="px-6 pt-6">
          <h3 className="text-foreground text-base font-semibold">{name}</h3>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="text-4xl font-bold tracking-tight">{price}</span>
            {period && <span className="text-muted-foreground text-sm">{period}</span>}
          </div>
          {models && (
            <p className="text-xs text-muted-foreground/70 mt-2 leading-relaxed min-h-[2.25rem]">
              {models}
            </p>
          )}
        </div>

        <div className="px-6 pb-6 pt-5 flex-1 flex flex-col">
          <div className="space-y-2.5 flex-1">
            {features.map((feature) => (
              <div key={feature} className="flex items-start gap-2.5">
                <Check
                  className={cn(
                    'w-4 h-4 shrink-0 mt-0.5',
                    popular ? 'text-brand' : 'text-foreground/50',
                  )}
                />
                <span className="text-sm text-muted-foreground">{feature}</span>
              </div>
            ))}
          </div>

          <Link href={href} className="mt-6 block">
            <Button className="w-full" variant={popular ? 'default' : 'outline'}>
              {ctaText}
              <ChevronRight className="ml-1 w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </GlassCard>
    </div>
  )
}
