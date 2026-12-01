/**
 * Disjoncteur par fournisseur.
 *
 * Le repli existant est REACTIF : il essaie un modele, attend l'echec, passe
 * au suivant. Avec trois tentatives, un fournisseur en panne fait attendre
 * l'utilisateur trois allers-retours avant la premiere reponse utile — et un
 * 5xx qui part en expiration coute plusieurs secondes chacun.
 *
 * Ce module retient quels fournisseurs viennent d'echouer, pour que la
 * requete suivante ne depense pas une tentative sur eux. C'est le seul
 * equilibrage honnete a ce stade : repartir « a l'avance » entre
 * fournisseurs supposerait de connaitre leur latence respective, qu'on ne
 * mesure pas encore, et reviendrait a repartir a l'aveugle.
 *
 * Deux proprietes tenues volontairement :
 *
 *   1. On ECARTE, on ne SUPPRIME jamais. Si tous les fournisseurs sont
 *      marques malades — une panne reseau de notre cote les marquerait tous
 *      —, la liste reste complete et le service continue d'essayer. Un
 *      disjoncteur qui coupe tout est une panne qu'on s'inflige.
 *
 *   2. Le reordonnancement ne peut pas rendre la requete plus chere. C'est
 *      l'appelant qui l'impose, avec la meme regle que le repli : un
 *      remplacant dont le multiplicateur depasse celui du modele ecarte
 *      n'est pas promu.
 *
 * Sans Upstash configure, tout est neutre : aucun fournisseur n'est marque,
 * et le comportement est exactement celui d'avant.
 */
import { cacheGet, cacheIncrement, cacheSet } from './upstash-cache'

/** Echecs consecutifs avant de mettre un fournisseur de cote. */
const SEUIL = 3

/**
 * Duree de mise a l'ecart.
 *
 * Assez long pour couvrir une saturation passagere, assez court pour qu'un
 * fournisseur retabli revienne vite. On ne sonde pas pour savoir s'il va
 * mieux : a l'expiration, la requete suivante le remet naturellement en
 * premiere ligne, et c'est elle qui tranche.
 */
const ECART_SECONDES = 60

/** Fenetre de comptage. Trois echecs espaces d'une heure ne sont pas une panne. */
const FENETRE_SECONDES = 120

const cle = (fournisseur: string) => `sante:${fournisseur.toLowerCase()}`
const cleEchecs = (fournisseur: string) => `sante:echecs:${fournisseur.toLowerCase()}`

/**
 * Un appel a echoue pour une raison imputable au fournisseur.
 *
 * A n'appeler que sur 429 et 5xx, et sur le compte a sec : une requete
 * malformee echouerait partout, et la compter ici ferait passer un
 * fournisseur en bonne sante pour malade.
 */
export async function noterEchec(fournisseur: string): Promise<void> {
  const n = await cacheIncrement(cleEchecs(fournisseur), FENETRE_SECONDES)
  if (n !== null && n >= SEUIL) {
    await cacheSet(cle(fournisseur), 1, ECART_SECONDES)
  }
}

/**
 * Un appel a reussi.
 *
 * Remet le compteur a zero, sinon trois echecs isoles sur une journee
 * finiraient par declencher le disjoncteur alors que le fournisseur repond
 * normalement entre-temps.
 */
export async function noterSucces(fournisseur: string): Promise<void> {
  await cacheSet(cleEchecs(fournisseur), 0, 1)
}

/**
 * Les fournisseurs a ecarter maintenant.
 *
 * Un seul aller-retour pour toute la liste : cette lecture est sur le chemin
 * de chaque requete de chat, y compris l'autocompletion.
 */
export async function fournisseursMalades(
  fournisseurs: string[],
): Promise<Set<string>> {
  const uniques = [...new Set(fournisseurs.map((f) => f.toLowerCase()))]
  const malades = new Set<string>()
  const lectures = await Promise.all(
    uniques.map(async (f) => [f, await cacheGet<number>(cle(f))] as const),
  )
  for (const [f, v] of lectures) {
    if (v) malades.add(f)
  }
  return malades
}

/**
 * Ecarte les modeles des fournisseurs malades, sans jamais en supprimer.
 *
 * `multiplicateur` sert la garantie de cout : un candidat n'est promu devant
 * un modele ecarte que s'il ne coute pas plus cher. Sinon l'ecart est
 * renonce et l'ordre d'origine tient — mieux vaut attendre un fournisseur
 * qui tousse que facturer l'utilisateur davantage sans qu'il l'ait demande.
 */
export function ecarterMalades<T>(
  candidats: T[],
  malades: Set<string>,
  fournisseur: (c: T) => string,
  multiplicateur: (c: T) => number,
  /**
   * Autorise-t-on a changer le modele de TETE ?
   *
   * Non quand l'utilisateur a nomme son modele : il a choisi, on ne lui
   * repond pas avec un autre sans le dire. On reordonne alors seulement la
   * suite, ce qui evite quand meme de gaspiller les tentatives 2 et 3 sur
   * un fournisseur en panne.
   *
   * Oui en mode Auto, ou il nous a justement demande de choisir.
   */
  peutDegagerLaTete = true,
): T[] {
  if (malades.size === 0 || candidats.length < 2) return candidats

  /*
   * On normalise l'ENSEMBLE aussi, pas seulement les candidats.
   *
   * `fournisseursMalades` rend deja des minuscules, donc s'en remettre a
   * l'appelant marcherait aujourd'hui. Mais `MODELS` ecrit « DeepSeek » et
   * « OpenRouter » : le premier appelant qui passerait un ensemble non
   * normalise n'ecarterait plus rien, en silence, et le disjoncteur
   * paraitrait simplement inefficace.
   */
  const estMalade = (c: T) => {
    const f = fournisseur(c).toLowerCase()
    for (const m of malades) {
      if (m.toLowerCase() === f) return true
    }
    return false
  }

  const sains = candidats.filter((c) => !estMalade(c))
  const souffrants = candidats.filter((c) => estMalade(c))

  // Tous malades : on ne coupe pas le service pour autant.
  if (sains.length === 0) return candidats

  /*
   * Le cout ne doit pas monter.
   *
   * Le premier candidat est celui que les etapes precedentes ont retenu —
   * capacite suffisante, cout le plus bas, solde respecte. S'il est malade,
   * on ne le degage que pour un remplacant au moins aussi economique.
   */
  const tete = candidats[0]
  if (estMalade(tete)) {
    // Choix explicite : la tete reste la tete, quoi qu'il arrive a son
    // fournisseur. On reordonne la suite, qui ne sert qu'en cas d'echec.
    if (!peutDegagerLaTete) {
      const suite = candidats.slice(1)
      const suiteSaine = suite.filter((c) => !estMalade(c))
      const suiteMalade = suite.filter((c) => estMalade(c))
      return [tete, ...suiteSaine, ...suiteMalade]
    }
    if (multiplicateur(sains[0]) > multiplicateur(tete)) return candidats
  }

  return [...sains, ...souffrants]
}
