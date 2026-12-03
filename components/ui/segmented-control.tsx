'use client'

import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export type SegmentItem = { id: string; label: string }

interface SegmentedControlProps {
  items: SegmentItem[]
  value: string
  onChange: (id: string) => void
  /**
   * Identifiant partage par la pillule glissante. Deux instances sur la meme
   * page doivent en avoir un different, sinon Framer Motion fait voler la
   * pillule d'un selecteur a l'autre.
   */
  layoutId?: string
  className?: string
}

/**
 * Selecteur en pillule arrondie avec glissement anime.
 *
 * Reprend le motif d'Anthropic : la pastille active coulisse d'un onglet a
 * l'autre au lieu de clignoter. Base sur `layoutId` : Framer Motion interpole
 * la position entre l'ancien et le nouveau bouton.
 */
export function SegmentedControl({
  items,
  value,
  onChange,
  layoutId = 'segmented-pill',
  className,
}: SegmentedControlProps) {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-border bg-card/70 backdrop-blur-xl p-1',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative rounded-full px-4 sm:px-5 py-2 text-sm font-medium transition-colors',
              active ? 'text-brand-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-gradient-to-r from-[var(--brand-2)] via-[var(--brand)] to-[var(--brand-3)] shadow-lg"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative z-10 whitespace-nowrap">{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}
