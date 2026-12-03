'use client'

import { motion, type HTMLMotionProps } from 'framer-motion'

type RevealProps = HTMLMotionProps<'div'> & {
  /** Decalage en millisecondes avant le declenchement. */
  delay?: number
  /** Distance de translation verticale au depart (px). */
  y?: number
  /** Ne jouer l'animation qu'une seule fois. */
  once?: boolean
}

/**
 * Apparition au defilement : fondu + leger glissement vertical.
 *
 * Le site rejouait l'animation a chaque passage (`viewport.once` absent) et
 * surtout demarrait a `opacity: 1` : aucun fondu, juste un glissement minime.
 * On centralise ici le bon reglage pour que chaque section marque de la meme
 * facon, sans recopier le `initial/animate` a trente endroits.
 */
export function Reveal({
  children,
  delay = 0,
  y = 22,
  once = true,
  ...props
}: RevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: '-80px' }}
      transition={{ duration: 0.55, delay: delay / 1000, ease: 'easeOut' }}
      {...props}
    >
      {children}
    </motion.div>
  )
}
