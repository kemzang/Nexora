import { resolveMx } from 'node:dns/promises'

import domaines from './domaines-jetables.json'

/**
 * @file Une adresse vient-elle d'un service de boites jetables ?
 *
 * Serveur uniquement : la liste pese pres de 200 Ko.
 *
 * Deux controles. Le domaine, dans une liste publique (`npm run
 * maj:jetables` pour la rafraichir). Puis la destination de son courrier :
 * ces services changent de nom chaque semaine mais pas de serveur —
 * `niceground.shop` envoyait le sien chez `duckmail.sbs`.
 *
 * Au moindre doute (DNS muet, domaine inconnu) on laisse passer : mieux vaut
 * un abus de plus qu'un vrai client refuse.
 */

/**
 * Vus chez nous et absents de la liste publique. A part, pour que
 * `npm run maj:jetables` (qui reecrit le JSON) ne les efface pas.
 * - echoplanck.com : compte cree le 18 decembre 2026, courrier chez
 *   shadequark.com, 197 000 credits consommes en deux heures.
 */
const VUS_CHEZ_NOUS = ['echoplanck.com', 'shadequark.com']

const JETABLES = new Set<string>([...domaines, ...VUS_CHEZ_NOUS])

/** Les messageries courantes : inutile d'interroger le DNS pour elles. */
const CONNUS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'yahoo.com', 'yahoo.fr', 'icloud.com', 'qq.com', '163.com', 'proton.me',
  'protonmail.com',
])

const DELAI_DNS_MS = 2000
const mxCache = new Map<string, boolean>()

/** Le domaine lui-meme, ou un domaine parent, est-il dans la liste ? */
export function domaineListe(domaine: string): boolean {
  const morceaux = domaine.toLowerCase().replace(/\.$/, '').split('.')
  for (let i = 0; i < morceaux.length - 1; i++) {
    if (JETABLES.has(morceaux.slice(i).join('.'))) return true
  }
  return false
}

async function courrierChezUnJetable(domaine: string): Promise<boolean> {
  const connu = mxCache.get(domaine)
  if (connu !== undefined) return connu
  let minuteur: ReturnType<typeof setTimeout> | undefined
  try {
    const serveurs = await Promise.race([
      resolveMx(domaine),
      new Promise<never>((_, rejeter) => {
        minuteur = setTimeout(() => rejeter(new Error('DNS trop lent')), DELAI_DNS_MS)
      }),
    ])
    const verdict = serveurs.some((s) => domaineListe(s.exchange))
    if (mxCache.size > 5000) mxCache.clear()
    mxCache.set(domaine, verdict)
    return verdict
  } catch {
    return false
  } finally {
    clearTimeout(minuteur)
  }
}

export async function estEmailJetable(email: string | null | undefined): Promise<boolean> {
  const domaine = email?.trim().toLowerCase().split('@')[1]
  if (!domaine || CONNUS.has(domaine)) return false
  return domaineListe(domaine) || courrierChezUnJetable(domaine)
}
