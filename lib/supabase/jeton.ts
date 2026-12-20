import { supabase } from './client'

/**
 * Le jeton de la session, sans jamais rester bloque.
 *
 * Vu le 20 decembre 2026 : sur un onglet reste ouvert, getSession() attendait
 * le rafraichissement du jeton, qui ne revenait jamais. Le bouton « Send
 * reply » tournait sans fin et rien ne partait vers le serveur.
 *
 * On attend getSession() au plus `delaiMs`. Au-dela, on reprend le jeton
 * enregistre par Supabase dans ce navigateur s'il n'a pas expire : le serveur
 * le verifie de toute facon. Sinon `null`, et l'appelant demande de recharger.
 */
export const CLE_SESSION = 'nxr-session'

export async function jetonSession(delaiMs = 6000): Promise<string | null> {
  const lecture = supabase.auth
    .getSession()
    .then((r) => r.data.session?.access_token ?? null)
    .catch(() => null)
  let minuteur: ReturnType<typeof setTimeout> | undefined
  const delai = new Promise<'delai'>((res) => {
    minuteur = setTimeout(() => res('delai'), delaiMs)
  })
  const r = await Promise.race([lecture, delai])
  clearTimeout(minuteur)
  if (r !== 'delai') return r
  return jetonEnregistre()
}

export function jetonEnregistre(maintenant = Date.now()): string | null {
  try {
    const brut = globalThis.localStorage?.getItem(CLE_SESSION)
    if (!brut) return null
    const s = JSON.parse(brut)
    const session = s?.access_token ? s : s?.currentSession
    if (!session?.access_token) return null
    // Une marge de 30 s : un jeton qui expire pendant la requete serait refuse.
    if (session.expires_at && session.expires_at * 1000 < maintenant + 30_000)
      return null
    return session.access_token
  } catch {
    return null
  }
}
