/**
 * Le prix d'un plan, fixe par le SERVEUR.
 *
 * La route d'initialisation NotchPay prenait le montant envoye par le
 * navigateur et ne verifiait un minimum qu'en euros. En XAF, USD ou GBP, on
 * pouvait donc lancer un paiement Enterprise d'un franc CFA ; et la
 * verification activait le plan sans jamais regarder le montant paye.
 *
 * Les prix de reference sont en euros. Le franc CFA est arrime a l'euro
 * (1 EUR = 655,957 XAF) ; le dollar et la livre suivent un taux prudent.
 * On accepte 5 % de marge pour les arrondis et les frais de change.
 */
export const PRIX_EUR: Record<string, number> = {
  starter: 5,
  pro: 12,
  business: 30,
  // Dix sieges a 30 $ au minimum, comme annonce.
  enterprise: 300,
}

const EUR_VERS: Record<string, number> = {
  EUR: 1,
  XAF: 655.957,
  USD: 1.0,
  GBP: 0.8,
}

const MARGE = 0.95

/** Montant minimal accepte pour ce plan dans cette devise, ou null. */
export function montantMinimal(plan: string, devise: string): number | null {
  const base = PRIX_EUR[plan]
  const taux = EUR_VERS[devise.toUpperCase()]
  if (base === undefined || taux === undefined) return null
  return Math.floor(base * taux * MARGE)
}

/** Le montant paye couvre-t-il le plan ? Faux au moindre doute. */
export function montantSuffisant(
  plan: string,
  devise: unknown,
  montant: unknown,
): boolean {
  if (typeof devise !== 'string') return false
  const n = Number(montant)
  if (!Number.isFinite(n) || n <= 0) return false
  const min = montantMinimal(plan, devise)
  return min !== null && n >= min
}
