/**
 * Verification d'une adresse contre la liste autorisee d'une clef.
 *
 * Volontairement sans dependance : une bibliotheque de plus sur le chemin
 * chaud de l'autocompletion pour comparer des entiers ne se justifie pas.
 */

/** `null` ou liste vide = aucune restriction. Voir la migration 025. */
export function adresseAutorisee(
  adresse: string | null | undefined,
  autorisees: string[] | null | undefined,
): boolean {
  if (!autorisees || autorisees.length === 0) return true

  // Pas d'adresse lisible alors qu'une restriction existe : on refuse. Une
  // restriction qu'on sait ne pas pouvoir appliquer ne doit pas devenir une
  // autorisation silencieuse — c'est tout l'interet de l'avoir posee.
  if (!adresse) return false

  const ip = normaliser(adresse)
  if (!ip) return false

  return autorisees.some((regle) => correspond(ip, regle.trim()))
}

/**
 * `x-forwarded-for` porte une liste : « client, proxy1, proxy2 ».
 *
 * Seule la PREMIERE compte, et seulement parce que Vercel la reecrit lui-meme
 * en tete de chaine. Prendre la derniere donnerait l'adresse du proxy, la
 * meme pour tout le monde, et la restriction ne filtrerait plus rien.
 */
export function adresseDuClient(headers: Headers): string | null {
  const direct = headers.get('x-real-ip')
  if (direct) return direct.trim()
  const chaine = headers.get('x-forwarded-for')
  if (!chaine) return null
  const premiere = chaine.split(',')[0]?.trim()
  return premiere || null
}

/** Retire le port, les crochets IPv6 et le prefixe IPv4-mappe. */
function normaliser(brut: string): string | null {
  let v = brut.trim()
  if (v.startsWith('[')) {
    const fin = v.indexOf(']')
    if (fin > 0) v = v.slice(1, fin)
  } else if ((v.match(/:/g) ?? []).length === 1) {
    // IPv4 avec port. Une IPv6 a plusieurs deux-points, on n'y touche pas.
    v = v.split(':')[0]
  }
  if (v.toLowerCase().startsWith('::ffff:')) v = v.slice(7)
  return v || null
}

function correspond(ip: string, regle: string): boolean {
  if (!regle) return false
  if (!regle.includes('/')) return ip === normaliser(regle)

  const [base, bitsBruts] = regle.split('/')
  const bits = Number(bitsBruts)
  if (!Number.isInteger(bits) || bits < 0) return false

  const a = enEntiers(ip)
  const b = enEntiers(base)
  if (!a || !b || a.length !== b.length) return false
  if (bits > a.length * 8) return false

  // Compare octet par octet, puis les bits restants du dernier octet.
  const pleins = Math.floor(bits / 8)
  for (let i = 0; i < pleins; i++) if (a[i] !== b[i]) return false
  const reste = bits % 8
  if (reste === 0) return true
  const masque = 0xff << (8 - reste) & 0xff
  return (a[pleins] & masque) === (b[pleins] & masque)
}

/** Octets d'une adresse, IPv4 ou IPv6. `null` si elle n'est pas lisible. */
function enEntiers(ip: string): number[] | null {
  if (ip.includes('.') && !ip.includes(':')) {
    const parts = ip.split('.')
    if (parts.length !== 4) return null
    const out: number[] = []
    for (const p of parts) {
      if (!/^\d{1,3}$/.test(p)) return null
      const n = Number(p)
      if (n > 255) return null
      out.push(n)
    }
    return out
  }

  if (!ip.includes(':')) return null
  const [avant, apres] = ip.split('::')
  const g = (s: string) => (s ? s.split(':').filter(Boolean) : [])
  const gauche = g(avant)
  const droite = apres === undefined ? [] : g(apres)
  const manquants = 8 - gauche.length - droite.length
  if (apres === undefined && gauche.length !== 8) return null
  if (manquants < 0) return null
  const groupes = [...gauche, ...Array(apres === undefined ? 0 : manquants).fill('0'), ...droite]
  if (groupes.length !== 8) return null

  const out: number[] = []
  for (const grp of groupes) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(grp)) return null
    const n = parseInt(grp, 16)
    out.push((n >> 8) & 0xff, n & 0xff)
  }
  return out
}
