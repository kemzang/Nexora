import { randomBytes } from 'crypto'

/**
 * Revendication d'un domaine, et preuve par DNS.
 *
 * Un domaine rattache fait rejoindre l'organisation a toute personne qui
 * s'inscrit avec une adresse de ce domaine. C'est pratique et c'est
 * dangereux : sans preuve, revendiquer `grosse-entreprise.com` suffirait a
 * absorber chacun de ses nouveaux inscrits.
 */

/** Sous-domaine ou la preuve est publiee. */
export const PREFIXE_TXT = '_nexora-verification'

export function nouveauJetonDomaine(): string {
  return `nexora-domain-verify=${randomBytes(16).toString('hex')}`
}

/**
 * Normalise ce que l'utilisateur a tape.
 *
 * Accepte `Example.COM`, `https://example.com/`, `example.com.` — et rend
 * `example.com`. Refuser une saisie correcte sur un point final ou un
 * schema colle ferait perdre du temps a tout le monde pour rien.
 */
export function normaliserDomaine(brut: string): string | null {
  let d = brut.trim().toLowerCase()
  d = d.replace(/^[a-z]+:\/\//, '')
  d = d.split('/')[0]
  d = d.split('@').pop() ?? d
  d = d.replace(/\.$/, '')
  d = d.replace(/:\d+$/, '')
  if (!d) return null
  // Au moins un point, aucun caractere exotique, pas de tiret en bord
  // d'etiquette.
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d)) {
    return null
  }
  return d
}

/**
 * Interroge le DNS par DNS-over-HTTPS.
 *
 * `dns.resolveTxt` de Node n'est pas disponible partout sur Vercel selon le
 * runtime, et une requete HTTPS marche dans les deux. On interroge Google
 * ET Cloudflare : un seul resolveur qui ne voit pas encore l'enregistrement
 * ferait echouer une verification pourtant correcte, et l'utilisateur
 * conclurait qu'il s'y est mal pris.
 */
export async function lireTxt(nom: string): Promise<string[]> {
  const sources = [
    `https://dns.google/resolve?name=${encodeURIComponent(nom)}&type=TXT`,
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(nom)}&type=TXT`,
  ]
  const valeurs = new Set<string>()
  for (const url of sources) {
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) continue
      const corps = (await res.json()) as { Answer?: { data?: string }[] }
      for (const a of corps.Answer ?? []) {
        if (typeof a.data === 'string') valeurs.add(a.data.replace(/^"|"$/g, ''))
      }
    } catch {
      // Resolveur injoignable : on tente l'autre. Deux echecs donneront une
      // liste vide, donc une verification non concluante — et non un faux
      // succes.
    }
  }
  return [...valeurs]
}

/** La preuve est-elle publiee ? */
export async function domaineVerifie(domaine: string, jeton: string): Promise<boolean> {
  const valeurs = await lireTxt(`${PREFIXE_TXT}.${domaine}`)
  return valeurs.includes(jeton)
}
