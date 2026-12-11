/**
 * @file A quel appareil appartient une clef de connexion.
 *
 * Chaque connexion (extension ou CLI) cree une clef `nxr_`. Pour eviter
 * qu'elles s'accumulent, `exchange-code` supprimait TOUTES les clefs de
 * connexion du compte avant d'en creer une. Effet de bord : une seule
 * session par compte. Se connecter au CLI deconnectait l'extension, un
 * second ordinateur deconnectait le premier — avec cinq minutes de retard,
 * le temps que le cache de jetons expire, et sans aucune explication.
 *
 * On ne remplace plus que la clef du MEME appareil : meme outil, meme
 * machine. L'empreinte est rangee dans `permissions`, qui n'intervient dans
 * aucun controle d'acces, ce qui evite une migration. On n'y met qu'un
 * condense : l'identifiant de machine brut n'a rien a faire en base.
 */

import { createHash } from 'node:crypto'

/** Les outils connus. Toute autre valeur est traitee comme l'extension. */
const OUTILS = new Set(['vscode', 'cli', 'jetbrains'])

/**
 * @param machineId identifiant envoye par le client, ou rien
 * @param client    'vscode', 'cli'... L'extension n'envoie rien : c'est le
 *                  cas historique, donc 'vscode' par defaut.
 * @returns l'empreinte, ou `null` quand le client n'a pas d'identifiant de
 *          machine (CLI anterieurs a ce correctif). Sans empreinte, on ne
 *          sait pas quelle clef remplacer : on n'en supprime aucune.
 */
export function empreinteAppareil(machineId: unknown, client: unknown): string | null {
  if (typeof machineId !== 'string' || machineId.trim().length < 8) return null
  const outil =
    typeof client === 'string' && OUTILS.has(client.toLowerCase()) ? client.toLowerCase() : 'vscode'
  return createHash('sha256').update(`${outil}:${machineId.trim()}`).digest('hex').slice(0, 32)
}
