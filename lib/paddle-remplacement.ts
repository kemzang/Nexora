import { paddleSubscriptionIdFromReference } from '@/lib/paddle'
import { appelerPaddle } from '@/lib/paddle-api'
import { captureServerError } from '@/lib/sentry'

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
    const ancien = await appelerPaddle('GET', `/subscriptions/${id}`)
    if (ancien?.status === 'canceled') return
    if (!clientId || ancien?.customer_id !== clientId) {
      throw new Error('Clients Paddle differents : a verifier a la main')
    }
    await appelerPaddle('POST', `/subscriptions/${id}/cancel`, { effective_from: 'immediately' })
  } catch (err) {
    // Le client risque d'etre preleve deux fois : quelqu'un doit le voir.
    console.error('[paddle] ancien abonnement non arrete:', reference, err)
    captureServerError(err, { context: 'ancien abonnement Paddle non arrete', reference })
  }
}
