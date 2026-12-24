import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Verifie la signature d'un crochet d'authentification Supabase (format
 * Standard Webhooks). Le secret est celui que le tableau de bord affiche,
 * sous la forme `v1,whsec_<base64>`.
 *
 * On refuse les messages de plus de 5 minutes : un message capte ne doit pas
 * pouvoir etre rejoue plus tard.
 */
export function signatureValide(
  secret: string,
  entetes: { id: string | null; horodatage: string | null; signature: string | null },
  corps: string,
  maintenant = Date.now(),
): boolean {
  const { id, horodatage, signature } = entetes
  if (!id || !horodatage || !signature) return false
  const t = Number(horodatage)
  if (!Number.isFinite(t) || Math.abs(maintenant / 1000 - t) > 300) return false

  const cle = Buffer.from(secret.replace(/^v1,/, '').replace(/^whsec_/, ''), 'base64')
  const attendue = createHmac('sha256', cle).update(`${id}.${horodatage}.${corps}`).digest()

  // Plusieurs signatures possibles (rotation de secret), separees par des espaces.
  return signature.split(' ').some((morceau) => {
    const [version, valeur] = morceau.split(',')
    if (version !== 'v1' || !valeur) return false
    const recue = Buffer.from(valeur, 'base64')
    return recue.length === attendue.length && timingSafeEqual(recue, attendue)
  })
}
