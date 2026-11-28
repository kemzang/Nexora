import { cacheIncrement } from '@/lib/upstash-cache'
import { PLANS, type PlanId } from '@/lib/models'

/**
 * Limite de requetes par jour, par forfait.
 *
 * `maxRequestsPerDay` est annonce sur la page tarifs depuis toujours — 200
 * pour Free, 500 Starter, 2 000 Pro, 5 000 Business — et n'etait applique
 * nulle part. Un compte gratuit avait donc exactement les memes limites
 * qu'un Business : aucune. C'est a la fois une ligne fausse sur la page
 * tarifs et la disparition d'une raison de passer au plan superieur.
 *
 * NE COMPTE QUE LE CHAT. L'autocompletion part a chaque pause de frappe :
 * des dizaines d'appels par minute, ce qui est normal et attendu. La compter
 * ici viderait les 200 requetes du plan gratuit en une heure de code, et les
 * 500 de Starter en une matinee. Les chiffres annonces n'ont de sens que
 * pour du chat, et la page tarifs le dit maintenant explicitement. Ce qui
 * borne l'autocompletion, c'est le quota mensuel de credits — la vraie
 * mesure de ce qu'elle coute.
 *
 * A ne pas confondre avec le limiteur du middleware : celui-la compte par
 * ADRESSE IP (300/min, 600 pour l'autocompletion) et sert a arreter un
 * emballement ou un abus. Il ne distingue pas les forfaits et ne peut pas :
 * plusieurs comptes partagent une IP d'entreprise, et un meme compte en
 * change en se deplacant.
 */

/** Au-dela de ce seuil, le forfait est considere comme illimite. */
export const SEUIL_ILLIMITE = 99_999

export interface VerdictQuotidien {
  autorise: boolean
  /** Appels deja comptes aujourd'hui, le present inclus. */
  utilise: number
  /** `null` quand le forfait est illimite. */
  limite: number | null
  /** Secondes avant la remise a zero (minuit UTC). */
  resetDans: number
}

/** Jour UTC, pour que la remise a zero soit la meme pour tout le monde. */
export function jourUtc(maintenant = new Date()): string {
  return maintenant.toISOString().slice(0, 10)
}

export function secondesAvantMinuitUtc(maintenant = new Date()): number {
  const minuit = Date.UTC(
    maintenant.getUTCFullYear(),
    maintenant.getUTCMonth(),
    maintenant.getUTCDate() + 1,
  )
  return Math.max(1, Math.ceil((minuit - maintenant.getTime()) / 1000))
}

/**
 * Compte un appel et dit s'il passe.
 *
 * Le compteur vit dans le cache partage, pas en memoire : sur Vercel chaque
 * instance a sa propre memoire, et un compteur local autoriserait autant de
 * fois la limite qu'il y a d'instances — c'est-a-dire aucune limite.
 *
 * **Laisse passer quand le cache ne repond pas.** Une panne d'Upstash qui
 * couperait l'acces de tous les clients payants serait un incident bien plus
 * grave que quelques requetes au-dela du quota pendant la panne.
 */
export async function compterAppelQuotidien(
  userId: string,
  plan: PlanId,
  increment: (key: string, ttl: number) => Promise<number | null> = cacheIncrement,
  maintenant = new Date(),
): Promise<VerdictQuotidien> {
  const limite = PLANS[plan]?.maxRequestsPerDay ?? 0
  const resetDans = secondesAvantMinuitUtc(maintenant)

  if (!limite || limite >= SEUIL_ILLIMITE) {
    return { autorise: true, utilise: 0, limite: null, resetDans }
  }

  const utilise = await increment(
    `rpd:${userId}:${jourUtc(maintenant)}`,
    resetDans,
  )

  if (utilise === null) {
    // Cache muet : on laisse passer, volontairement. Voir plus haut.
    return { autorise: true, utilise: 0, limite, resetDans }
  }

  return { autorise: utilise <= limite, utilise, limite, resetDans }
}

/** Message rendu au client. Dit la limite, le forfait, et quand ca repart. */
export function messageLimiteAtteinte(v: VerdictQuotidien, plan: PlanId): string {
  const heures = Math.ceil(v.resetDans / 3600)
  const quand = heures <= 1 ? 'in less than an hour' : `in about ${heures} hours`
  return (
    `You have used all ${v.limite} requests included in the ${PLANS[plan].name} ` +
    `plan today. Your allowance resets ${quand}.`
  )
}
