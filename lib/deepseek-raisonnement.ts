import type { AIModel } from '@/lib/models'

/**
 * Reflexion de DeepSeek en mode agent.
 *
 * Depuis le 14 decembre 2026, `deepseek-flash` est servi par
 * DeepSeek-V4.1-Flash-1214, qui reflechit PAR DEFAUT. La documentation de
 * DeepSeek pose alors une regle : quand la requete porte des `tools`, le
 * `reasoning_content` des etapes precedentes doit etre renvoye, sinon 400
 * (« The `reasoning_content` in the thinking mode must be passed back »).
 *
 * Nos clients ne renvoient pas ce champ. Jusqu'au 18 decembre, on coupait
 * donc la reflexion des qu'il y avait des outils, et le banc Nexora_site a
 * montre le prix : un agent qui explore sans se decider, puis tourne en rond.
 *
 * Desormais le serveur garde lui-meme ces reflexions (lib/memoire-raisonnement)
 * et les remet dans l'historique. On ne coupe plus que si l'une d'elles
 * manque pour le tour en cours (cache expire ou injoignable, etape faite par
 * un autre modele) : la regle de DeepSeek ne serait pas respectee.
 */
export function reglageRaisonnementDeepSeek(
  model: Pick<AIModel, 'provider'>,
  avecOutils: boolean,
  reflexionsCompletes: boolean,
): { thinking?: { type: 'disabled' } } {
  return model.provider === 'DeepSeek' && avecOutils && !reflexionsCompletes
    ? { thinking: { type: 'disabled' } }
    : {}
}

/** Le refus de DeepSeek quand une reflexion manque malgre tout. */
export function refusFauteDeReflexion(status: number, texte: string): boolean {
  return status === 400 && /reasoning_content/i.test(texte)
}
