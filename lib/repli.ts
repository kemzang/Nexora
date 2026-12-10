/**
 * Essayer les modeles dans l'ordre, et passer au suivant quand il le faut.
 *
 * Sorti de la route de chat pour pouvoir etre teste tel qu'il tourne : c'est
 * lui qui decide si l'utilisateur recoit une reponse quand un fournisseur
 * tombe. Deux regles s'y sont ajoutees, toutes deux nees du meme scenario —
 * nos credits Anthropic arrivent a zero :
 *
 *   1. un 401 du fournisseur fait passer au suivant. C'est NOTRE clef qui est
 *      refusee, pas la requete ; on s'arretait pourtant net ;
 *   2. un echec qui tient au COMPTE (clef refusee, credits epuises) ecarte
 *      tous les modeles du meme fournisseur pour cette requete. Sinon les
 *      trois tentatives partaient sur Sonnet, Haiku puis Opus — trois refus
 *      identiques — et DeepSeek, qui pouvait repondre, n'etait jamais tente.
 */

export const OUT_OF_CREDIT =
  /credit balance|insufficient[_ ]quota|insufficient credit|exceeded your current quota|billing|payment required|RESOURCE_EXHAUSTED|quota exceeded/i

/**
 * L'echec vient-il du fournisseur (un autre pourrait repondre) plutot que de
 * la requete (elle echouerait partout) ?
 *
 * Un 402 vient toujours de notre facturation chez lui, jamais de la requete.
 */
export function vautUnAutreEssai(status: number, texte = ''): boolean {
  return (
    status === 401 ||
    status === 402 ||
    status === 429 ||
    status >= 500 ||
    ((status === 400 || status === 403) && OUT_OF_CREDIT.test(texte))
  )
}

/** L'echec tient-il au compte chez le fournisseur, donc a tous ses modeles ? */
export function echecDuCompte(status: number, texte = ''): boolean {
  return (
    status === 401 ||
    status === 402 ||
    ((status === 400 || status === 403 || status === 429) &&
      OUT_OF_CREDIT.test(texte))
  )
}

export interface Preparation {
  /**
   * L'appel part avec la clef d'une equipe, pas la notre. Son refus ne dit
   * rien de notre compte : on ne condamne pas le fournisseur pour autant.
   */
  clefDuClient: boolean
}

export interface IssueDesTentatives<C, P> {
  gagnant: { candidat: C; preparation: P; reponse: Response } | null
  dernierEchec: { candidat: C; status: number; texte: string } | null
  tentes: C[]
}

export async function essayerDansLOrdre<C, P extends Preparation>(options: {
  candidats: C[]
  /** Nombre d'appels REELLEMENT partis, au plus. */
  max: number
  fournisseur: (c: C) => string
  /** null : modele non deployable (pas de clef), on passe sans compter. */
  preparer: (c: C) => Promise<P | null>
  envoyer: (c: C, p: P) => Promise<Response>
  surSucces?: (c: C) => void
  surEchec?: (c: C, status: number, texte: string, relance: boolean) => void
}): Promise<IssueDesTentatives<C, P>> {
  const { candidats, max, fournisseur, preparer, envoyer } = options
  const comptesEnPanne = new Set<string>()
  const tentes: C[] = []
  let dernierEchec: IssueDesTentatives<C, P>['dernierEchec'] = null

  for (const candidat of candidats) {
    if (tentes.length >= max) break
    if (comptesEnPanne.has(fournisseur(candidat))) continue

    const preparation = await preparer(candidat)
    if (!preparation) continue

    tentes.push(candidat)
    const reponse = await envoyer(candidat, preparation)
    if (reponse.ok) {
      options.surSucces?.(candidat)
      return { gagnant: { candidat, preparation, reponse }, dernierEchec, tentes }
    }

    const texte = await reponse.text()
    dernierEchec = { candidat, status: reponse.status, texte }
    const relance = vautUnAutreEssai(reponse.status, texte)
    options.surEchec?.(candidat, reponse.status, texte, relance)
    // Erreur imputable a la requete : la reessayer ailleurs donnerait le
    // meme resultat.
    if (!relance) break
    if (!preparation.clefDuClient && echecDuCompte(reponse.status, texte)) {
      comptesEnPanne.add(fournisseur(candidat))
    }
  }

  return { gagnant: null, dernierEchec, tentes }
}
