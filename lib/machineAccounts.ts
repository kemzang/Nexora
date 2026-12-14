import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { estEmailJetable } from './emails-jetables'
import { cacheDel, cacheGet, cacheSet } from './upstash-cache'

/**
 * Comptes gratuits par machine.
 *
 * Le palier gratuit offre 100 000 credits par mois et par compte, et rien
 * n'empechait d'en ouvrir autant que d'adresses jetables — chacun consommant
 * de vrais appels d'API factures a Nexora.
 *
 * On lie donc chaque compte a la machine qui l'a active. Au-dela de la limite,
 * les comptes suivants gardent l'acces au produit mais perdent le quota
 * gratuit. Rien ne le leur annonce : un message expliquerait comment
 * contourner. Les plans payants ne sont jamais affectes.
 */

export const MAX_FREE_ACCOUNTS_PER_MACHINE = 2

function service(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )
}

/** Un identifiant d'editeur est un UUID ou un hash ; on refuse le reste. */
function sane(machineId: unknown): string | null {
  if (typeof machineId !== 'string') return null
  const id = machineId.trim()
  return /^[A-Za-z0-9._:-]{8,128}$/.test(id) ? id : null
}

/**
 * Enregistre le lien compte-machine et bloque le quota gratuit si la machine
 * en porte deja trop.
 *
 * Idempotent : la cle primaire composee absorbe les connexions repetees du
 * meme compte sur la meme machine.
 */
export async function linkAccountToMachine(
  userId: string,
  rawMachineId: unknown,
): Promise<void> {
  const machineId = sane(rawMachineId)
  if (!machineId) return

  const db = service()

  await db.from('machine_accounts')
    .upsert({ machine_id: machineId, user_id: userId }, { onConflict: 'machine_id,user_id' })

  const { data, error } = await db
    .from('machine_accounts')
    .select('user_id')
    .eq('machine_id', machineId)
    .order('created_at', { ascending: true })

  if (error || !data) return

  // Les premiers arrives gardent leur quota ; seuls les suivants le perdent.
  // Trier par date d'arrivee evite qu'une nouvelle connexion d'un ancien
  // compte ne le penalise retroactivement.
  const blocked = data.slice(MAX_FREE_ACCOUNTS_PER_MACHINE).map((r) => r.user_id)
  if (blocked.includes(userId)) {
    await db.from('user_profiles')
      .update({ free_quota_blocked: true })
      .eq('id', userId)
  }
  // Le compte vient d'etre lie, ou de perdre son quota : sans cette
  // invalidation, l'ancien verdict durerait le temps du cache.
  blocageCache.delete(userId)
  await cacheDel(cleBlocage(userId))
}

/** Pourquoi un compte gratuit n'a pas de credits offerts. */
export type RaisonBlocage = 'machine' | 'disposable' | 'unlinked'

/**
 * Date a partir de laquelle un NOUVEAU compte gratuit doit s'etre connecte une
 * fois depuis un editeur ou la CLI pour recevoir ses credits. Absente : la
 * regle est inactive.
 *
 * Sans cette regle, une clef creee sur le site donnait les credits sans jamais
 * passer par la limite de comptes par machine. Elle reste un interrupteur
 * parce que les plugins IntelliJ anterieurs a `link-machine` n'envoient aucun
 * identifiant : l'activer avant leur mise a jour couperait de vrais clients.
 */
function liaisonExigeeDepuis(): number | null {
  const date = Date.parse(process.env.FREE_CREDITS_REQUIRE_EDITOR_SINCE ?? '')
  return Number.isNaN(date) ? null : date
}

interface Identite {
  jetable: boolean
  creeLe: string | null
}

/** Adresse et date d'inscription : elles ne changent pas, une journee de cache. */
async function identite(db: SupabaseClient, userId: string): Promise<Identite | null> {
  const partage = await cacheGet<Identite>(`identite:${userId}`)
  if (partage && typeof partage === 'object') return partage
  try {
    const { data, error } = await db.auth.admin.getUserById(userId)
    if (error || !data?.user) return null
    const lue = {
      jetable: await estEmailJetable(data.user.email),
      creeLe: data.user.created_at ?? null,
    }
    void cacheSet(`identite:${userId}`, lue, 86_400)
    return lue
  } catch {
    return null
  }
}

/**
 * Pourquoi ce compte n'a pas de credits gratuits, ou `null` s'il y a droit.
 *
 * Le client est facultatif : plusieurs routes concernees n'en ouvrent pas
 * (reclassement, embeddings). Leur en imposer un pour poser cette question
 * aurait ete la raison parfaite de ne pas la poser du tout — et c'est
 * exactement ce qui s'etait passe.
 *
 * Toute erreur de lecture repond « pas bloque » : une panne ne doit priver
 * personne de son quota.
 */
export async function raisonBlocageGratuit(
  db: SupabaseClient | null | undefined,
  userId: string,
): Promise<RaisonBlocage | null> {
  /*
   * Mis en cache une minute : la question est posee a chaque appel, y compris
   * par l'autocompletion qui part a chaque pause de frappe.
   */
  const enMemoire = blocageCache.get(userId)
  if (enMemoire && enMemoire.expiresAt > Date.now()) return enMemoire.raison

  const garder = (raison: RaisonBlocage | null) => {
    blocageCache.set(userId, { raison, expiresAt: Date.now() + 60_000 })
    return raison
  }

  const partage = await cacheGet<string>(cleBlocage(userId))
  if (typeof partage === 'string') {
    return garder(partage === 'aucune' ? null : (partage as RaisonBlocage))
  }

  const client = db ?? service()
  const [profil, qui] = await Promise.all([
    client
      .from('user_profiles')
      .select('free_quota_blocked')
      .eq('id', userId)
      .maybeSingle(),
    identite(client, userId),
  ])

  let raison: RaisonBlocage | null = null
  if (qui?.jetable) raison = 'disposable'
  else if (profil.error || !profil.data) return null
  else if (profil.data.free_quota_blocked) raison = 'machine'
  else {
    const depuis = liaisonExigeeDepuis()
    if (depuis !== null && qui?.creeLe && Date.parse(qui.creeLe) >= depuis) {
      const { data, error } = await client
        .from('machine_accounts')
        .select('machine_id')
        .eq('user_id', userId)
        .limit(1)
      if (error) return null
      if (!data?.length) raison = 'unlinked'
    }
  }

  void cacheSet(cleBlocage(userId), raison ?? 'aucune', 60)
  return garder(raison)
}

/** Le compte a-t-il perdu son quota gratuit ? Faux en cas d'erreur. */
export async function isFreeQuotaBlocked(
  db: SupabaseClient | null | undefined,
  userId: string,
): Promise<boolean> {
  return (await raisonBlocageGratuit(db, userId)) !== null
}

/**
 * Ce qu'on dit a l'utilisateur. La limite par machine reste volontairement
 * vague : l'expliquer reviendrait a expliquer comment la contourner.
 */
export function messageBlocage(raison: RaisonBlocage): string {
  switch (raison) {
    case 'disposable':
      return 'Free credits are not available with a temporary email address. Use your regular email, or choose a paid plan.'
    case 'unlinked':
      return 'To activate your free credits, sign in once from the Nexora extension or the CLI (latest version).'
    default:
      return 'Monthly free credits are not available on this account.'
  }
}

const cleBlocage = (userId: string) => `freeblock2:${userId}`
const blocageCache = new Map<string, { raison: RaisonBlocage | null; expiresAt: number }>()
