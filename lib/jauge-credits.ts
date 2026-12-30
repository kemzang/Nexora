/**
 * Ce que le tableau de bord affiche des credits d'un compte.
 *
 * Un compte gratuit sans credits (pas encore active, par exemple) a un solde
 * de 0 sans avoir rien depense. La jauge deduisait la depense du solde : un
 * compte tout neuf lisait « 500 000 / 500 000 » en rouge, avec le conseil de
 * payer. La depense vient donc du compteur, jamais du solde.
 */
export interface Jauge {
  utilises: number
  restant: number
  pourcent: number
  /** Pret de la limite, ou limite atteinte. Jamais pour un compte bloque. */
  alerte: 'proche' | 'epuise' | null
}

export function jaugeCredits(o: {
  limite: number
  utilises: number
  bloque?: boolean
}): Jauge {
  const utilises = Math.max(0, o.utilises)
  const pourcent =
    o.limite > 0 ? Math.min(100, Math.round((utilises / o.limite) * 100)) : 0
  const restant = o.bloque ? 0 : Math.max(0, o.limite - utilises)
  const alerte = o.bloque
    ? null
    : o.limite > 0 && restant === 0
      ? 'epuise'
      : pourcent > 80
        ? 'proche'
        : null
  return { utilises, restant, pourcent, alerte }
}
