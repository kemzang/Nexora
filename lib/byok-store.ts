import { dechiffrer } from '@/lib/byok'
import { cacheGet, cacheSet } from '@/lib/upstash-cache'

/**
 * Lecture de la clef fournisseur d'une equipe, sur le chemin chaud.
 *
 * Separe de `lib/byok.ts`, qui reste purement cryptographique et testable
 * sans base.
 */

/**
 * Ce qui est mis en cache est la valeur CHIFFREE, jamais la clef en clair.
 *
 * Un cache partage est une base de plus : y deposer les clefs Anthropic de
 * nos clients en clair annulerait tout le soin pris a les chiffrer dans
 * Postgres. Le dechiffrement se refait a chaque appel — quelques
 * microsecondes — et le cache ne contient rien d'exploitable sans
 * BYOK_ENCRYPTION_KEY.
 */
const TTL_SECONDES = 60

/** Marqueur d'absence, pour ne pas reinterroger la base a chaque requete. */
const AUCUNE = '-'

export async function clefFournisseurEquipe(
  db: { from: (t: string) => any },
  orgId: string,
  provider: string,
): Promise<string | null> {
  const cle = `byok:${orgId}:${provider}`

  const enCache = await cacheGet<string>(cle)
  if (enCache === AUCUNE) return null
  if (typeof enCache === 'string' && enCache.length > 0) {
    try {
      return dechiffrer(enCache)
    } catch {
      // Valeur illisible : on repart de la base plutot que de refuser le
      // service sur un cache corrompu.
    }
  }

  const { data } = await db
    .from('org_provider_keys')
    .select('secret_encrypted')
    .eq('organization_id', orgId)
    .eq('provider', provider)
    .eq('is_active', true)
    .maybeSingle()

  if (!data?.secret_encrypted) {
    void cacheSet(cle, AUCUNE, TTL_SECONDES)
    return null
  }

  void cacheSet(cle, data.secret_encrypted, TTL_SECONDES)
  try {
    return dechiffrer(data.secret_encrypted)
  } catch {
    // Clef illisible — clef maitresse changee, ligne corrompue. On rend null
    // plutot que de lever : l'appel retombe sur notre propre clef et le
    // client continue de travailler. L'administrateur verra la clef en
    // erreur dans son tableau de bord.
    console.error(`[byok] clef illisible pour org ${orgId} / ${provider}`)
    return null
  }
}

/** Vide le cache apres un changement de clef, pour que l'effet soit immediat. */
export async function oublierClefEquipe(orgId: string, provider: string): Promise<void> {
  await cacheSet(`byok:${orgId}:${provider}`, '', 1)
}
