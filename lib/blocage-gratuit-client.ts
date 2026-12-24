import { supabase } from '@/lib/supabase/client'

/**
 * Pourquoi ce compte gratuit n'a pas de credits, ou null : le verdict du
 * serveur, le meme que celui du proxy de chat.
 *
 * Le tableau de bord calcule le solde lui-meme et ne voyait pas ce blocage :
 * un troisieme compte sur une meme machine lisait « 500 000 credits », puis
 * se faisait refuser dans l'editeur. En cas d'erreur, null : on n'affiche
 * pas un blocage qu'on n'a pas pu verifier.
 */
export async function blocageGratuit(): Promise<string | null> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session) return null
    const res = await fetch('/api/proxy/ide/credits', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
    if (!res.ok) return null
    const body = await res.json()
    return typeof body?.freeCreditsBlocked === 'string' ? body.freeCreditsBlocked : null
  } catch {
    return null
  }
}
