/**
 * Previent les pages ouvertes sur un salon qu'il y a du nouveau.
 *
 * Avant, elles s'abonnaient aux changements de la base (`postgres_changes`) :
 * Supabase interroge alors la base plusieurs fois par seconde tant qu'UNE
 * page reste ouverte, meme dans un onglet oublie. C'etait 73 % du temps de la
 * base. Un signal « broadcast » ne touche pas la base.
 *
 * Le signal ne porte aucun contenu : il dit seulement quoi relire. La lecture
 * passe par les regles d'acces habituelles, donc connaitre l'identifiant d'un
 * salon n'apprend rien de ce qui s'y dit.
 */
export type Nouveaute = 'messages' | 'membres' | 'commentaires'

export const EVENEMENT_SALON = 'nouveau'
export const sujetDuSalon = (roomId: string) => `salon:${roomId}`

/**
 * Delai avant la prochaine lecture d'un salon par le flux de l'extension :
 * court pendant une conversation, long quand plus personne n'ecrit.
 */
export function delaiDeLecture(dernierMessage: string, maintenant = Date.now()): number {
  const calme = maintenant - Date.parse(dernierMessage)
  if (!(calme > 60_000)) return 1_000
  return calme > 300_000 ? 5_000 : 2_500
}
