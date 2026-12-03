import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

interface MarqueeProps {
  children: ReactNode
  /** Sens de defilement inverse (droite vers gauche par defaut). */
  reverse?: boolean
  className?: string
}

/**
 * Bandeau defilant infini.
 *
 * Le contenu est rendu deux fois a l'identique ; l'animation translate de
 * -50 %, donc la seconde copie prend exactement la place de la premiere et la
 * boucle est invisible. Chaque moitie porte son propre `pr-4` : sans cela, la
 * marge externe casserait l'alignement des deux copies.
 */
export function Marquee({ children, reverse, className }: MarqueeProps) {
  return (
    <div className={cn('marquee-mask marquee-paused overflow-hidden', className)}>
      <div className={cn('marquee', reverse && 'marquee-reverse')}>
        <div className="flex shrink-0 items-center gap-4 pr-4">{children}</div>
        <div className="flex shrink-0 items-center gap-4 pr-4" aria-hidden>
          {children}
        </div>
      </div>
    </div>
  )
}
