import { messagePaddle, paddleApiBaseUrl, paddleSubscriptionIdFromReference } from '@/lib/paddle'
import { captureServerError } from '@/lib/sentry'

const DELAI_MS = 8_000
const ESSAIS = 2

async function appeler(chemin: string, corps?: unknown): Promise<any> {
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(`${paddleApiBaseUrl()}${chemin}`, {
        method: corps ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${process.env.PADDLE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: corps ? JSON.stringify(corps) : undefined,
        signal: AbortSignal.timeout(DELAI_MS),
      })
      if (r.ok) return (await r.json()).data
      throw new Error(messagePaddle(r.status, await r.text().catch(() => '')))
    } catch (err) {
      if (essai >= ESSAIS) throw err
    }
  }
}

/**
 * Arrete chez Paddle un abonnement qu'un autre a remplace.
 *
 * Changer de forfait ouvre un NOUVEL abonnement : l'ancien, seulement ferme
 * dans notre base, continuait d'etre preleve chaque mois.
 *
 * `clientId` est le client Paddle du nouvel abonnement. L'identifiant de
 * compte vient du navigateur : sans cette comparaison, un paiement au nom
 * d'un autre couperait son abonnement, sans retour possible.
 */
export async function arreterRemplace(
  reference: string,
  clientId: string | null | undefined,
): Promise<void> {
  const id = paddleSubscriptionIdFromReference(reference)
  if (!id) return
  try {
    const ancien = await appeler(`/subscriptions/${id}`)
    if (ancien?.status === 'canceled') return
    if (!clientId || ancien?.customer_id !== clientId) {
      throw new Error('Clients Paddle differents : a verifier a la main')
    }
    await appeler(`/subscriptions/${id}/cancel`, { effective_from: 'immediately' })
  } catch (err) {
    // Le client risque d'etre preleve deux fois : quelqu'un doit le voir.
    console.error('[paddle] ancien abonnement non arrete:', reference, err)
    captureServerError(err, { context: 'ancien abonnement Paddle non arrete', reference })
  }
}
