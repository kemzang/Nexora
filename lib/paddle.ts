import { PLANS, type PlanId } from './models'

/**
 * Paddle price IDs — un produit/prix par plan payant, créés dans le
 * dashboard Paddle (Catalogue > Produits). Contrairement à Lemon Squeezy, le
 * checkout Paddle s'ouvre directement côté client (Paddle.Checkout.open)
 * avec l'ID du prix, donc ces IDs doivent être publics (NEXT_PUBLIC_) — ce
 * ne sont pas des secrets, juste des identifiants de catalogue.
 */
export const PADDLE_PRICE_IDS: Partial<Record<PlanId, string>> = {
  starter: process.env.NEXT_PUBLIC_PADDLE_PRICE_STARTER,
  pro: process.env.NEXT_PUBLIC_PADDLE_PRICE_PRO,
  business: process.env.NEXT_PUBLIC_PADDLE_PRICE_BUSINESS,
  enterprise: process.env.NEXT_PUBLIC_PADDLE_PRICE_ENTERPRISE,
}

/** Un jeton client Paddle "test_..." pointe vers le sandbox, "live_..." vers la prod. */
export function isPaddleSandbox(clientToken: string | undefined): boolean {
  return !clientToken || clientToken.startsWith('test_')
}

/** Base URL de l'API Paddle server-side, selon PADDLE_ENV (voir .env.local). */
export function paddleApiBaseUrl(): string {
  return process.env.PADDLE_ENV === 'production'
    ? 'https://api.paddle.com'
    : 'https://sandbox-api.paddle.com'
}

/** Extrait l'id de souscription Paddle depuis la référence stockée en base ("paddle_sub_<id>"). */
export function paddleSubscriptionIdFromReference(reference: string): string | null {
  const m = reference.match(/^paddle_sub_(.+)$/)
  return m ? m[1] : null
}

/**
 * Traduit une reponse d'erreur Paddle en message exploitable.
 *
 * « Erreur Paddle (403) » ne dit rien a personne : il a fallu lire le code,
 * la configuration Vercel et la documentation pour comprendre un refus, alors
 * que la reponse de Paddle portait la raison depuis le debut.
 *
 * Un 403 ici a presque toujours la meme cause : la cle et l'abonnement ne
 * sont pas dans le meme environnement. `paddleApiBaseUrl()` ci-dessus retombe
 * sur le sandbox des que PADDLE_ENV ne vaut pas exactement « production », ce
 * qui veut dire qu'une variable absente ou mal orthographiee envoie une cle de
 * production interroger le sandbox — et Paddle repond 403.
 */
export function messagePaddle(status: number, corps: string): string {
  let code = ''
  let detail = ''
  try {
    const j = JSON.parse(corps)
    code = j?.error?.code ?? ''
    detail = j?.error?.detail ?? ''
  } catch {
    // Paddle a renvoye autre chose que du JSON — on garde le texte brut,
    // tronque : un corps d'erreur entier dans un toast est illisible.
    detail = corps.slice(0, 200)
  }

  if (status === 403) {
    return (
      `Paddle refused the request (403${code ? ` ${code}` : ''}). ` +
      'Check that PADDLE_ENV and PADDLE_API_KEY point at the same environment ' +
      'as the subscription' +
      (detail ? ` — ${detail}` : '') +
      '.'
    )
  }
  if (status === 404) {
    return (
      'Paddle does not know this subscription (404). ' +
      'It was most likely created in the other environment.'
    )
  }
  return `Paddle error (${status})${code ? ` ${code}` : ''}${detail ? ` — ${detail}` : ''}`
}

export interface ArticlePaddle {
  quantity?: number
  price?: {
    id?: string
    unit_price?: { amount?: string; currency_code?: string }
  }
}

/** Dix sieges : le plancher annonce pour Enterprise. */
const SIEGES_ENTERPRISE = 10
/** Du moins cher au plus cher. */
export const FORFAITS_INDIVIDUELS = ['starter', 'pro', 'business'] as const
const INDIVIDUELS = [...FORFAITS_INDIVIDUELS].reverse()
const DEVISES = ['USD', 'EUR', 'GBP']

/** Le forfait dont le tarif figure dans ces articles, ou null si inconnu. */
export function planVendu(
  articles: ArticlePaddle[] | null | undefined,
  tarifs: Partial<Record<PlanId, string | undefined>> = PADDLE_PRICE_IDS,
): PlanId | null {
  const ids = (articles ?? []).map((a) => a.price?.id).filter(Boolean)
  const plans = Object.keys(tarifs) as PlanId[]
  for (const id of ids) {
    const plan = plans.find((p) => tarifs[p] === id)
    if (plan) return plan
  }
  return null
}

/**
 * Le forfait que ce paiement couvre, d'apres ce que Paddle a vendu.
 *
 * Le webhook activait `custom_data.plan`, que le NAVIGATEUR envoie a
 * l'ouverture du paiement : on pouvait payer Starter et recevoir Business.
 * `annonce` ne sert plus qu'a departager, et seulement si le montant suit.
 */
export function planPaye(
  articles: ArticlePaddle[] | null | undefined,
  annonce: string | undefined,
  tarifs: Partial<Record<PlanId, string | undefined>> = PADDLE_PRICE_IDS,
): PlanId | null {
  let total = 0
  const vendu = planVendu(articles, tarifs)
  for (const a of articles ?? []) {
    const prix = a.price?.unit_price
    const centimes = Number(prix?.amount) * (a.quantity ?? 1)
    if (centimes > 0 && DEVISES.includes(prix?.currency_code ?? '')) total += centimes
  }
  if (vendu && vendu !== 'enterprise') return vendu

  // 5 % de tolerance : arrondis d'une devise a l'autre.
  const couvre = (p: PlanId, sieges = 1) => total >= PLANS[p].price * sieges * 95
  if ((vendu ?? annonce) === 'enterprise' && couvre('enterprise', SIEGES_ENTERPRISE)) {
    return 'enterprise'
  }
  // Tarif inconnu : un client qui a paye ne doit pas rester sans rien.
  const voulu = INDIVIDUELS.find((p) => p === annonce)
  if (voulu && couvre(voulu)) return voulu
  return INDIVIDUELS.find((p) => couvre(p)) ?? null
}
