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
 *   3. un refus du COMPTE ne consomme pas de tentative. Le 15 decembre 2026,
 *      Anthropic, OpenRouter et Google refusaient tous nos appels (credits
 *      epuises, offre gratuite) : les trois tentatives partaient sur ces
 *      trois fournisseurs, et DeepSeek, quatrieme, n'etait jamais essaye.
 *      Les utilisateurs recevaient « tous les modeles sont occupes » alors
 *      qu'un modele de leur forfait repondait. Un tel refus arrive en
 *      quelques millisecondes : il ne fait pas attendre l'utilisateur, et le
 *      plafond de tentatives n'existe que pour borner l'attente.
 */

/*
 * « usage limits » : la limite de depense mensuelle fixee dans la console
 * Anthropic. Atteinte le 17 decembre 2026, elle coupait Claude jusqu'au 1er
 * janvier sans repli : le message ne ressemblait a aucun motif ci-dessous.
 */
export const OUT_OF_CREDIT =
  /credit balance|insufficient[_ ]quota|insufficient credit|exceeded your current quota|billing|payment required|RESOURCE_EXHAUSTED|quota exceeded|usage limits?|spend(?:ing)? limit/i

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
    // Le fournisseur a trop attendu, ou ne connait pas (ou plus) ce modele :
    // la requete n'y est pour rien. Un modele retire bloquait tout le monde.
    status === 404 ||
    status === 408 ||
    status === 429 ||
    status >= 500 ||
    (status === 400 && OUT_OF_CREDIT.test(texte)) ||
    // 403 : notre clef n'a pas le droit. Sauf si c'est le contenu qui est
    // refuse : on ne le represente pas ailleurs.
    (status === 403 && !/moderation|flagged|content policy|safety/i.test(texte))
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

/** Au-dela, attendre coute plus cher que changer de modele. */
const ATTENTE_MAX_MS = 5_000

/**
 * Combien attendre avant de redemander au MEME modele, ou null pour passer
 * tout de suite au suivant.
 *
 * Une surcharge ou une coupure reseau dure souvent moins d'une seconde. On
 * retente donc une fois : l'utilisateur garde le modele qu'il a choisi. Quand
 * le fournisseur annonce son delai (`Retry-After`), on le croit ; s'il est
 * long, inutile d'insister.
 */
export function delaiAvantNouvelEssai(reponse: Response, texte = ''): number | null {
  if (echecDuCompte(reponse.status, texte)) return null
  // 504 : il nous a deja fait attendre, une seconde attente serait de trop.
  if (reponse.status === 504 || (reponse.status !== 429 && reponse.status < 500)) return null
  const brut = reponse.headers.get('retry-after-ms') ?? reponse.headers.get('retry-after')
  if (!brut) return reponse.status === 429 ? null : 400
  const n = Number(brut)
  if (!Number.isFinite(n)) return null
  const ms = reponse.headers.has('retry-after-ms') ? n : n * 1000
  return ms <= ATTENTE_MAX_MS ? Math.max(0, ms) : null
}

/**
 * Longueur de reponse a demander a CE modele.
 *
 * La longueur est calculee pour le premier modele, puis servait telle quelle
 * aux replis : un repli de Sonnet demandait 64 000 jetons a GLM via
 * OpenRouter, qui reserve le prix de toute la reponse d'avance et refusait
 * des que notre credit chez lui passait sous ce montant. Chaque modele garde
 * ses propres bornes : sa sortie maximale, et un quart de sa fenetre.
 */
export function sortiePourLeModele(
  maxTokens: number,
  modele: { maxOutput: number; contextWindow: number },
): number {
  return Math.max(
    1,
    Math.min(maxTokens, modele.maxOutput, Math.floor(modele.contextWindow / 4)),
  )
}

/** En dessous, une reponse ne sert a rien : mieux vaut passer au suivant. */
const SORTIE_UTILE_MIN = 256

/**
 * Longueur de reponse que le credit restant chez le fournisseur permet
 * encore, quand il le dit (« can only afford 14093 » chez OpenRouter), ou
 * null. On garde une marge : le prix de l'entree bouge entre deux appels.
 */
export function sortieAbordable(status: number, texte = ''): number | null {
  if (status !== 402) return null
  const m = texte.match(/can only afford (\d+)/i)
  if (!m) return null
  const n = Math.floor(Number(m[1]) * 0.9)
  return n >= SORTIE_UTILE_MIN ? n : null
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
  /** Remplace en test, pour ne pas attendre vraiment. */
  attendre?: (ms: number) => Promise<void>
  surSucces?: (c: C) => void
  surEchec?: (c: C, status: number, texte: string, relance: boolean) => void
}): Promise<IssueDesTentatives<C, P>> {
  const { candidats, max, fournisseur, preparer, envoyer } = options
  const attendre = options.attendre ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  // Une connexion refusee ou un DNS en panne LEVE au lieu de repondre. Sans
  // ceci, l'exception sautait par-dessus le repli et finissait en 500, alors
  // qu'un autre fournisseur pouvait repondre.
  const appeler = async (c: C, p: P): Promise<Response> => {
    try {
      return await envoyer(c, p)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'network error'
      return new Response(JSON.stringify({ error: { message } }), { status: 502 })
    }
  }
  // La connexion peut aussi tomber pendant qu'on lit l'explication du refus :
  // l'exception faisait perdre le repli de la meme facon.
  const lire = async (r: Response): Promise<string> => {
    if (r.ok) return ''
    try {
      return await r.text()
    } catch {
      return ''
    }
  }
  const comptesEnPanne = new Set<string>()
  const tentes: C[] = []
  // Appels qui ont fait ATTENDRE l'utilisateur : seuls ceux-la comptent pour
  // le plafond (regle 3).
  let essais = 0
  let dernierEchec: IssueDesTentatives<C, P>['dernierEchec'] = null

  for (const candidat of candidats) {
    if (essais >= max) break
    if (comptesEnPanne.has(fournisseur(candidat))) continue

    let preparation: P | null
    try {
      preparation = await preparer(candidat)
    } catch (e) {
      // Panne chez nous (base injoignable) : le modele suivant peut passer.
      console.error('[repli] preparation impossible:', e)
      dernierEchec = { candidat, status: 503, texte: '' }
      continue
    }
    if (!preparation) continue

    tentes.push(candidat)
    let reponse = await appeler(candidat, preparation)
    let texte = await lire(reponse)
    if (!reponse.ok) {
      const ms = delaiAvantNouvelEssai(reponse, texte)
      if (ms !== null) {
        await attendre(ms)
        reponse = await appeler(candidat, preparation)
        texte = await lire(reponse)
      }
    }
    if (reponse.ok) {
      options.surSucces?.(candidat)
      return { gagnant: { candidat, preparation, reponse }, dernierEchec, tentes }
    }

    dernierEchec = { candidat, status: reponse.status, texte }
    const relance = vautUnAutreEssai(reponse.status, texte)
    options.surEchec?.(candidat, reponse.status, texte, relance)
    // Erreur imputable a la requete : la reessayer ailleurs donnerait le
    // meme resultat.
    if (!relance) break
    if (!preparation.clefDuClient && echecDuCompte(reponse.status, texte)) {
      comptesEnPanne.add(fournisseur(candidat))
    } else {
      essais++
    }
  }

  return { gagnant: null, dernierEchec, tentes }
}
