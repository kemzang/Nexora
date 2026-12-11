/**
 * @file Ne basculer que vers un modele assez grand pour la conversation.
 *
 * La taille de la requete est verifiee contre la fenetre du PREMIER
 * candidat. Mais si celui-ci est en panne ou ecarte (fournisseur malade),
 * le repli passe au suivant, qui peut etre bien plus petit : Claude
 * (1 000 000 de jetons) puis DeepSeek (64 000). Une longue conversation
 * partait alors vers un modele qui ne pouvait pas la lire, et echouait.
 *
 * On retire donc des tentatives les modeles trop petits pour CETTE
 * requete. Le proxy ne coupe jamais l'historique lui-meme : mieux vaut un
 * modele qui lit tout qu'une reponse construite sur une conversation
 * amputee.
 */

/** ~4 caracteres par jeton, l'approximation deja utilisee par estimateTokens(). */
const CARACTERES_PAR_JETON = 4

export function garderCeuxQuiTiennent<T extends { contextWindow: number }>(
  candidats: T[],
  caracteresEnvoyes: number,
  jetonsDeReponse: number,
): T[] {
  const tiennent = candidats.filter(
    (c) => Math.max(0, c.contextWindow - jetonsDeReponse) * CARACTERES_PAR_JETON >= caracteresEnvoyes,
  )
  // Aucun ne tient : on garde la liste telle quelle. Le controle fait plus
  // haut sur le premier candidat a deja renvoye l'erreur explicite au
  // client si la conversation etait vraiment trop longue.
  return tiennent.length > 0 ? tiennent : candidats
}
