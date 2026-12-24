/**
 * Echange le code de connexion contre la cle Nexora, UNE seule fois.
 *
 * Le code ne sert qu'une fois : le serveur l'efface des qu'il a donne la
 * cle. Recharger la page (ou y revenir) relancait l'echange, qui echouait,
 * et l'erreur remplacait la cle a l'ecran. Vu le 24 decembre 2026 : premier
 * echange reussi, deuxieme chargement 8 s plus tard, « Code invalide ou
 * expire », et l'utilisateur n'a jamais vu sa cle. La cle obtenue est donc
 * gardee pour cet onglet seulement (sessionStorage), sous le code.
 */
export type ResultatEchange = { ok: true; cle: string } | { ok: false; message: string }

const PREFIXE = 'nexora-cle-pour-code:'

type Stockage = Pick<Storage, 'getItem' | 'setItem'>

export async function echangerCodeUneFois(
  code: string,
  state: string | null,
  stockage: Stockage | undefined = typeof window !== 'undefined' ? window.sessionStorage : undefined,
  envoyer: typeof fetch = fetch,
): Promise<ResultatEchange> {
  const deja = stockage?.getItem(PREFIXE + code)
  if (deja) return { ok: true, cle: deja }

  let res: Response
  try {
    res = await envoyer('/api/auth/exchange-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, state }),
    })
  } catch {
    return { ok: false, message: 'Connection error. Check your network and try again.' }
  }
  const data = await res.json().catch(() => ({}) as Record<string, unknown>)
  if (res.ok && typeof data.access_token === 'string' && data.access_token) {
    try {
      stockage?.setItem(PREFIXE + code, data.access_token)
    } catch {
      /* stockage plein ou interdit : la cle s'affiche quand meme */
    }
    return { ok: true, cle: data.access_token }
  }
  if (res.status === 400) {
    return {
      ok: false,
      message:
        'This sign-in link has already been used or has expired. Go back to your editor and click Sign in again to get a new key.',
    }
  }
  return { ok: false, message: 'Something went wrong on our side. Try signing in again in a minute.' }
}
