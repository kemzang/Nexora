'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

type Entree = { id: string; texte: string }

/**
 * Sommaire de la page courante.
 *
 * Construit depuis le DOM apres le rendu, et non depuis une liste ecrite a
 * la main : les sept pages de doc n'ont pas a declarer leurs titres deux
 * fois, et un titre ajoute apparait ici sans que personne y pense. Les
 * identifiants d'ancrage sont poses ici aussi, pour la meme raison.
 *
 * Il occupe la bande droite laissee libre par la colonne de lecture. Sans
 * lui, un ecran large montre un grand vide a droite du texte.
 */
export function DocsToc() {
  const ici = usePathname()
  const [entrees, setEntrees] = useState<Entree[]>([])
  const [actif, setActif] = useState<string>('')

  useEffect(() => {
    const titres = Array.from(
      document.querySelectorAll<HTMLHeadingElement>('main h2'),
    )

    const trouvees = titres.map((h, i) => {
      if (!h.id) {
        const base =
          h.textContent
            ?.toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || `section-${i}`
        h.id = base
      }
      // `scroll-mt` : sans marge, l'en-tete colle recouvre le titre vise.
      h.classList.add('scroll-mt-24')
      return { id: h.id, texte: h.textContent ?? '' }
    })

    setEntrees(trouvees)
    if (trouvees.length === 0) return

    // Le titre actif est le dernier passe sous l'en-tete.
    const observateur = new IntersectionObserver(
      (entries) => {
        const visibles = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target.id)
        if (visibles.length > 0) setActif(visibles[0])
      },
      { rootMargin: '-80px 0px -70% 0px' },
    )
    titres.forEach((h) => observateur.observe(h))
    return () => observateur.disconnect()
  }, [ici])

  if (entrees.length < 2) {
    // Un sommaire d'une seule entree ne renseigne sur rien.
    return null
  }

  return (
    <nav className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto py-10 pr-8">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
        On this page
      </p>
      <ul className="space-y-1 border-l border-border/50">
        {entrees.map((e) => (
          <li key={e.id}>
            <a
              href={`#${e.id}`}
              className={`-ml-px block border-l-2 py-1 pl-3 text-[14px] leading-snug transition-colors ${
                actif === e.id
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {e.texte}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
