import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

/**
 * Chiffrement des clefs API que les clients nous confient.
 *
 * Nos propres clefs `nxr_` sont HACHEES : on n'a jamais besoin de les relire,
 * seulement de reconnaitre celle qu'on nous presente. Une clef fournisseur,
 * elle, doit repartir en clair vers Anthropic ou OpenRouter. Il faut donc du
 * chiffrement reversible, et accepter d'en etre le depositaire.
 *
 * Ce que cela engage : une fuite de la base devient une fuite des clefs
 * Anthropic de nos clients. D'ou AES-256-GCM — qui authentifie en plus de
 * chiffrer, donc une ligne modifiee en base est rejetee au lieu d'etre
 * dechiffree en silence — et une clef maitresse qui ne vit QUE dans
 * l'environnement, jamais en base. Qui vole la base sans l'environnement
 * n'a rien.
 */

const ALGO = 'aes-256-gcm'
const TAILLE_IV = 12 // recommandation GCM
const TAILLE_TAG = 16

/**
 * Clef maitresse, 32 octets en base64 dans `BYOK_ENCRYPTION_KEY`.
 *
 * Lue a chaque appel et non au chargement du module : une variable
 * d'environnement absente doit faire echouer l'operation qui en a besoin,
 * pas empecher tout le fichier de s'importer — sinon un deploiement sans
 * cette clef casse des routes qui n'ont rien a voir avec le BYOK.
 *
 * La generer : `openssl rand -base64 32`
 */
function clefMaitresse(): Buffer {
  const brut = process.env.BYOK_ENCRYPTION_KEY
  if (!brut) {
    throw new Error('BYOK_ENCRYPTION_KEY manquante : impossible de traiter une clef client')
  }
  const clef = Buffer.from(brut, 'base64')
  if (clef.length !== 32) {
    throw new Error(
      `BYOK_ENCRYPTION_KEY doit faire 32 octets une fois decodee, elle en fait ${clef.length}`,
    )
  }
  return clef
}

/**
 * Chiffre une clef fournisseur.
 *
 * Le resultat porte tout ce qu'il faut pour le dechiffrer sauf le secret :
 * `iv.tag.chiffre`, en base64url. Un format autonome evite trois colonnes
 * qu'on finirait par desynchroniser.
 */
export function chiffrer(clair: string): string {
  const iv = randomBytes(TAILLE_IV)
  const c = createCipheriv(ALGO, clefMaitresse(), iv)
  const chiffre = Buffer.concat([c.update(clair, 'utf8'), c.final()])
  const tag = c.getAuthTag()
  return [iv.toString('base64url'), tag.toString('base64url'), chiffre.toString('base64url')].join('.')
}

/**
 * Dechiffre. Leve si la valeur a ete alteree — c'est le role du tag GCM, et
 * c'est voulu : mieux vaut un appel qui echoue qu'une clef silencieusement
 * corrompue envoyee a un fournisseur.
 */
export function dechiffrer(stocke: string): string {
  const parts = stocke.split('.')
  if (parts.length !== 3) throw new Error('Valeur chiffree malformee')
  const [iv, tag, chiffre] = parts.map((p) => Buffer.from(p, 'base64url'))
  if (iv.length !== TAILLE_IV || tag.length !== TAILLE_TAG) {
    throw new Error('Valeur chiffree malformee')
  }
  const d = createDecipheriv(ALGO, clefMaitresse(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(chiffre), d.final()]).toString('utf8')
}

/**
 * Les quatre derniers caracteres, seule partie jamais renvoyee a un
 * navigateur. Assez pour qu'un administrateur reconnaisse laquelle de ses
 * clefs il regarde, inutile pour s'en servir.
 */
export function quatreDerniers(clair: string): string {
  return clair.slice(-4)
}

/** Fournisseurs pour lesquels une equipe peut apporter sa propre clef. */
export const FOURNISSEURS_BYOK = ['Anthropic', 'Google', 'DeepSeek', 'OpenRouter'] as const
export type FournisseurByok = (typeof FOURNISSEURS_BYOK)[number]

export function estFournisseurByok(v: unknown): v is FournisseurByok {
  return typeof v === 'string' && (FOURNISSEURS_BYOK as readonly string[]).includes(v)
}
