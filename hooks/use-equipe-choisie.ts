'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * L'equipe que le tableau de bord regarde.
 *
 * Un compte peut appartenir a plusieurs equipes. Trois ecrans en dependent —
 * Equipe, Apercu, Abonnement — et ils doivent montrer la MEME. Un selecteur
 * par ecran laisserait l'utilisateur lire les credits d'une equipe en
 * croyant voir ceux d'une autre.
 *
 * Stocke dans le navigateur, pas sur le serveur : c'est une preference
 * d'affichage, elle n'a pas a suivre le compte d'un poste a l'autre, et
 * l'ecrire en base pour ca serait un aller-retour a chaque changement
 * d'onglet.
 *
 * A ne pas confondre avec l'equipe FACTUREE lors d'un appel au modele :
 * celle-la est portee par la clef API, parce qu'un reglage global de
 * navigateur ne peut rien dire d'utile quand deux projets tournent en meme
 * temps dans deux fenetres de l'editeur.
 */
const CLE = 'nexora.equipe-choisie'

export function useEquipeChoisie(): [string, (v: string) => void] {
  const [equipe, setEquipeEtat] = useState('')

  // Lue apres le montage et non a l'initialisation : le rendu serveur n'a
  // pas de localStorage, et lire pendant le rendu donnerait deux arbres
  // differents entre serveur et client.
  useEffect(() => {
    try {
      setEquipeEtat(window.localStorage.getItem(CLE) ?? '')
    } catch {
      // Navigation privee, stockage bloque : on reste sur l'equipe par
      // defaut plutot que de casser la page.
    }
  }, [])

  const setEquipe = useCallback((v: string) => {
    setEquipeEtat(v)
    try {
      if (v) window.localStorage.setItem(CLE, v)
      else window.localStorage.removeItem(CLE)
    } catch {
      // Sans consequence : le choix vaut pour cette session.
    }
  }, [])

  return [equipe, setEquipe]
}

/** Ajoute `?orgId=` a une route du tableau de bord, si une equipe est choisie. */
export function avecEquipe(chemin: string, equipe: string): string {
  if (!equipe) return chemin
  const separateur = chemin.includes('?') ? '&' : '?'
  return `${chemin}${separateur}orgId=${encodeURIComponent(equipe)}`
}
