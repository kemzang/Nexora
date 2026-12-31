/**
 * Ce que la page de paiement affiche a cote du formulaire de Paddle.
 *
 * Les montants viennent TOUJOURS des evenements de Paddle, jamais d'un calcul
 * de notre part : la taxe depend du pays saisi, et un total faux d'un centime
 * sur une page de paiement fait douter de tout le reste.
 */
export type Montants = {
  devise: string
  sousTotal: number
  remise: number
  taxe: number
  total: number
  /** Total des mois suivants ; il differe du premier quand une remise expire. */
  ensuite: number
  pays: string | null
}

const nombre = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

/** Lit un evenement de caisse. `null` s'il ne porte pas de total exploitable. */
export function lireMontants(data: unknown): Montants | null {
  const d = data as Record<string, any> | null | undefined
  const total = nombre(d?.totals?.total)
  const sousTotal = nombre(d?.totals?.subtotal)
  if (!d || total === null || sousTotal === null || typeof d.currency_code !== 'string') return null
  const pays = d.customer?.address?.country_code
  return {
    devise: d.currency_code,
    sousTotal,
    remise: nombre(d.totals.discount) ?? 0,
    taxe: nombre(d.totals.tax) ?? 0,
    total,
    ensuite: nombre(d.recurring_totals?.total) ?? total,
    pays: typeof pays === 'string' && /^[A-Z]{2}$/.test(pays) ? pays : null,
  }
}

export function formaterMontant(montant: number, devise: string, langue: string): string {
  try {
    return new Intl.NumberFormat(langue, {
      style: 'currency',
      currency: devise,
      currencyDisplay: 'narrowSymbol',
    }).format(montant)
  } catch {
    return `${montant.toFixed(2)} ${devise}`
  }
}

/** Meme jour le mois suivant ; le 31 janvier donne le dernier jour de fevrier. */
export function prochaineEcheance(depuis: Date): Date {
  const dernierJour = new Date(depuis.getFullYear(), depuis.getMonth() + 2, 0).getDate()
  return new Date(depuis.getFullYear(), depuis.getMonth() + 1, Math.min(depuis.getDate(), dernierJour))
}
