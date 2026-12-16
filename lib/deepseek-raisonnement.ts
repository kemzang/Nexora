import type { AIModel } from '@/lib/models'

/**
 * Raisonnement de DeepSeek en mode agent : coupe.
 *
 * Depuis le 14 decembre 2026, `deepseek-flash` est servi par
 * DeepSeek-V4.1-Flash-1214, qui raisonne PAR DEFAUT. La documentation de
 * DeepSeek pose alors une regle : quand la requete porte des `tools`, le
 * `reasoning_content` de tous les tours precedents doit etre renvoye, sinon
 * 400 (« The `reasoning_content` in the thinking mode must be passed back »).
 *
 * Nos clients (extension, CLI) ne renvoient pas ce champ, et ceux deja
 * installes ne le renverront jamais. Le banc l'a montre le 16 decembre :
 * 400 en pleine tache longue, et cinq reponses de suite vides, coupees par
 * la limite de longueur parce que le raisonnement avait mange tout le budget.
 *
 * Sans outils (simple discussion), la regle ne s'applique pas : DeepSeek
 * ignore le raisonnement renvoye ou non. On garde donc son raisonnement la.
 */
export function reglageRaisonnementDeepSeek(
  model: Pick<AIModel, 'provider'>,
  avecOutils: boolean,
): { thinking?: { type: 'disabled' } } {
  return model.provider === 'DeepSeek' && avecOutils ? { thinking: { type: 'disabled' } } : {}
}
