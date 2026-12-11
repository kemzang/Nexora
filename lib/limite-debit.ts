/**
 * @file Limite de debit qui ne fait pas attendre la requete.
 *
 * Le middleware attendait la reponse d'Upstash avant de laisser passer
 * chaque appel au proxy de modeles : ~185 ms mesures en production, a CHAQUE
 * message de l'agent et a chaque suggestion d'autocompletion, pour une
 * limite (300 et 600 par minute) qu'un usage normal n'approche jamais.
 *
 * Ici la decision est immediate. Elle s'appuie sur deux choses deja
 * disponibles :
 *
 *  - le compteur local de l'instance, exact pour ce qu'elle a vu ;
 *  - le dernier verdict partage (Upstash) obtenu pour cette meme cle.
 *
 * Upstash est mis a jour en arriere-plan (`waitUntil`), et son verdict sert
 * aux requetes suivantes. Une rafale abusive est donc coupee des que le
 * compteur partage l'a vue, soit une requete plus tard. On perd la precision
 * a la requete pres, pas la protection : les quotas mensuels et journaliers,
 * eux, restent verifies dans la route avant tout appel facture.
 */

export interface Verdict {
  allowed: boolean
  remaining: number
  /** Secondes avant que la fenetre ne se libere. */
  resetIn: number
}

const derniersVerdicts = new Map<string, { verdict: Verdict; jusqua: number }>()

/** Au-dela, on purge les entrees expirees pour borner la memoire. */
const TAILLE_MAX = 10_000

function purger(maintenant: number) {
  if (derniersVerdicts.size < TAILLE_MAX) return
  for (const [cle, entree] of derniersVerdicts) {
    if (entree.jusqua <= maintenant) derniersVerdicts.delete(cle)
  }
}

/**
 * @param cle      ip + seau
 * @param local    compteur de l'instance (compte la requete au passage)
 * @param partage  compteur partage ; `null` s'il est absent ou injoignable
 * @returns le verdict a appliquer tout de suite, et la mise a jour a confier
 *          a `waitUntil` — elle ne rejette jamais.
 */
export function verifierSansAttendre(
  cle: string,
  local: () => Verdict,
  partage: () => Promise<Verdict | null>,
  maintenant = Date.now(),
): { verdict: Verdict; miseAJour: Promise<void> } {
  const verdictLocal = local()
  const connu = derniersVerdicts.get(cle)
  const refusPartage =
    connu && connu.jusqua > maintenant && !connu.verdict.allowed ? connu.verdict : null

  const verdict = !verdictLocal.allowed ? verdictLocal : refusPartage ?? verdictLocal

  const miseAJour = partage()
    .then((v) => {
      if (!v) return
      purger(maintenant)
      derniersVerdicts.set(cle, {
        verdict: v,
        jusqua: maintenant + Math.max(1, v.resetIn) * 1000,
      })
    })
    .catch(() => {
      // Upstash injoignable : le compteur local continue de proteger.
    })

  return { verdict, miseAJour }
}

/** Pour les tests. */
export function oublierVerdicts() {
  derniersVerdicts.clear()
}
