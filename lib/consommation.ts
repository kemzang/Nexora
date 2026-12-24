import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Lire la consommation sans se faire couper à 1 000 lignes.
 *
 * Supabase (PostgREST) ne renvoie jamais plus de 1 000 lignes par requête,
 * sans le signaler. Le 24 décembre 2026, le tableau de bord d'un compte qui
 * avait fait plus de 1 000 appels dans le mois affichait 5,8 millions de
 * crédits consommés et « 1000 requests », pendant que l'extension, qui
 * demande la somme au serveur, en affichait 35,8 millions : le vrai chiffre,
 * celui qui bloque. Le même plafond rendait aussi inopérantes la limite
 * mensuelle d'appels et le quota de l'autocomplétion.
 *
 * Règle : un total se calcule en base (fonction get_monthly_usage, ou un
 * comptage `head: true`), jamais en additionnant des lignes rapatriées. Là
 * où il faut vraiment les lignes (le graphique jour par jour), on les lit
 * page par page.
 */

export const TAILLE_DE_PAGE = 1000

type Ligne = { tokens_total: number | null; tokens_input: number | null }

export function sommeDesLignes(lignes: Ligne[]): number {
  return lignes.reduce((s, r) => s + (r.tokens_total ?? r.tokens_input ?? 0), 0)
}

/**
 * Toutes les lignes de consommation d'un utilisateur depuis une date, page
 * par page. `colonnes` doit inclure ce dont l'appelant a besoin.
 */
export async function lignesDeConsommation<T>(
  client: SupabaseClient,
  userId: string,
  depuis: string,
  colonnes: string,
  pageMax = 200,
): Promise<T[]> {
  const toutes: T[] = []
  for (let page = 0; page < pageMax; page++) {
    const debut = page * TAILLE_DE_PAGE
    const { data, error } = await client
      .from('usage_sessions')
      .select(colonnes)
      .eq('user_id', userId)
      .gte('started_at', depuis)
      .order('started_at', { ascending: true })
      .range(debut, debut + TAILLE_DE_PAGE - 1)
    if (error) throw error
    const lot = (data ?? []) as T[]
    toutes.push(...lot)
    if (lot.length < TAILLE_DE_PAGE) break
  }
  return toutes
}

/**
 * Crédits consommés depuis une date : la somme faite par la base, et
 * seulement si la fonction manque, la somme des lignes lues page par page.
 */
export async function consommationDepuis(
  client: SupabaseClient,
  userId: string,
  depuis: string,
): Promise<number> {
  const { data, error } = await client.rpc('get_monthly_usage', {
    p_user_id: userId,
    p_since: depuis,
  })
  if (!error && data !== null && data !== undefined) return Number(data) || 0
  const lignes = await lignesDeConsommation<Ligne>(
    client,
    userId,
    depuis,
    'tokens_total, tokens_input',
  )
  return sommeDesLignes(lignes)
}

/** Nombre d'appels depuis une date, compté par la base. */
export async function appelsDepuis(
  client: SupabaseClient,
  userId: string,
  depuis: string,
  sessionType?: string,
): Promise<number> {
  let requete = client
    .from('usage_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('started_at', depuis)
  if (sessionType) requete = requete.eq('session_type', sessionType)
  const { count, error } = await requete
  if (error) throw error
  return count ?? 0
}
