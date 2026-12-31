/**
 * Ou renvoyer quelqu'un une fois connecte.
 *
 * Deux defauts reunis ici. La page de connexion suivait `redirect` tel quel :
 * un lien `?redirect=javascript:…` executait du code avec la session de la
 * victime, et `?redirect=https://autre-site` l'envoyait sur une copie. Et les
 * invitations (`next`) et les salons (`return`) passaient leur adresse sous un
 * autre nom, que personne ne lisait : la personne finissait sur son tableau de
 * bord au lieu de l'equipe ou du salon qui l'attendait.
 */
const NOMS = ['redirect', 'next', 'return'] as const

/** Chemin interne demande, ou `null`. Jamais une adresse d'un autre site. */
export function retourConnexion(params: Pick<URLSearchParams, 'get'>, origine: string): string | null {
  const voulu = NOMS.map((n) => params.get(n)).find(Boolean)
  if (!voulu) return null
  try {
    const url = new URL(voulu, origine)
    if (url.origin !== new URL(origine).origin) return null
    // Se renvoyer a la connexion tournerait en rond.
    if (/^\/auth\/(login|register)\/?$/.test(url.pathname)) return null
    const chemin = url.pathname + url.search + url.hash
    // « https://site//ailleurs.com » a la bonne origine, mais son chemin seul
    // redevient l'adresse d'un autre site.
    return chemin.startsWith('//') ? null : chemin
  } catch {
    return null
  }
}

/** Garde la destination en passant de la connexion a l'inscription. */
export function suffixeRetour(params: Pick<URLSearchParams, 'get'>, origine: string): string {
  const chemin = retourConnexion(params, origine)
  return chemin ? `?redirect=${encodeURIComponent(chemin)}` : ''
}
