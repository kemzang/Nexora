import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  FORFAITS_INDIVIDUELS,
  PADDLE_PRICE_IDS,
  paddleSubscriptionIdFromReference,
  planVendu,
} from '@/lib/paddle'
import { appelerPaddle } from '@/lib/paddle-api'
import { captureServerError } from '@/lib/sentry'

// ── Passage a un forfait inferieur, a la fin de la periode payee ────────────
// Le tarif change chez Paddle tout de suite, sans rien facturer : c'est le
// prochain prelevement qui sera au nouveau prix. Chez nous le forfait paye
// reste actif, et le webhook ne le remplace qu'a ce prelevement.
//
// Seulement vers le BAS (ou retour au forfait en cours) : vers le haut, ce
// chemin donnerait un forfait plus cher sans le faire payer.

/** Paddle verrouille un abonnement 30 minutes avant son prelevement. */
const VERROU_MS = 35 * 60_000
/** Ecart tolere entre notre date de fin et celle de Paddle. */
const ECART_MS = 60 * 60_000

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

const rang = (slug: string | null | undefined) =>
  (FORFAITS_INDIVIDUELS as readonly string[]).indexOf(slug ?? '')

const refus = (error: string, status: number) => NextResponse.json({ error }, { status })

/** L'abonnement Paddle en cours de ce compte, ou null. */
async function abonnement(req: NextRequest) {
  const jeton = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!jeton) return { connecte: false as const }
  const {
    data: { user },
  } = await admin.auth.getUser(jeton)
  if (!user) return { connecte: false as const }

  const { data } = await admin
    .from('user_subscriptions')
    .select('stripe_subscription_id, current_period_end, cancel_at_period_end, subscription_plans(slug)')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle()
  const id = paddleSubscriptionIdFromReference(data?.stripe_subscription_id ?? '')
  const actuel: string = (data?.subscription_plans as any)?.slug
  const fin = Date.parse(data?.current_period_end ?? '')
  if (!id || rang(actuel) < 0 || !(fin > Date.now())) return { connecte: true as const, sub: null }
  return {
    connecte: true as const,
    sub: { id, actuel, fin, arretPrevu: !!data?.cancel_at_period_end },
  }
}

/** Dit a l'ecran si un changement est deja programme. */
export async function GET(req: NextRequest) {
  const { connecte, sub } = await abonnement(req)
  if (!connecte) return refus('Unauthorized', 401)
  if (!sub) return NextResponse.json({ possible: false, prevu: null })
  try {
    const chezPaddle = await appelerPaddle('GET', `/subscriptions/${sub.id}`)
    const vendu = planVendu(chezPaddle?.items)
    return NextResponse.json({
      possible: true,
      prevu: vendu && rang(vendu) >= 0 && vendu !== sub.actuel ? vendu : null,
    })
  } catch (err) {
    console.error('[paddle change-plan] lecture impossible:', err)
    return NextResponse.json({ possible: false, prevu: null })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { connecte, sub } = await abonnement(req)
    if (!connecte) return refus('Unauthorized', 401)
    if (!sub) return refus('No active paid subscription.', 404)

    const voulu = (await req.json().catch(() => null))?.plan
    const prix = rang(voulu) >= 0 ? PADDLE_PRICE_IDS[voulu as 'starter'] : undefined
    if (!prix || rang(voulu) > rang(sub.actuel)) return refus('This plan is not available here.', 400)
    if (sub.arretPrevu) return refus('Turn automatic renewal back on first.', 409)
    if (sub.fin - Date.now() < VERROU_MS) {
      return refus('Your plan renews in a few minutes. Please try again after that.', 409)
    }

    const chezPaddle = await appelerPaddle('GET', `/subscriptions/${sub.id}`)
    const finPaddle = Date.parse(chezPaddle?.current_billing_period?.ends_at ?? '')
    // Dates differentes : un prelevement a eu lieu et notre base ne le sait pas
    // encore. Revenir a Pro ici le donnerait au prix de Starter.
    if (chezPaddle?.status !== 'active' || !(Math.abs(finPaddle - sub.fin) < ECART_MS)) {
      return refus('Your subscription is being updated. Please try again in a few minutes.', 409)
    }
    if (chezPaddle.scheduled_change) return refus('Turn automatic renewal back on first.', 409)

    if (planVendu(chezPaddle.items) !== voulu) {
      await appelerPaddle('PATCH', `/subscriptions/${sub.id}`, {
        items: [{ price_id: prix, quantity: 1 }],
        proration_billing_mode: 'do_not_bill',
      })
    }
    return NextResponse.json({ success: true, prevu: voulu === sub.actuel ? null : voulu })
  } catch (err) {
    console.error('[paddle change-plan] error:', err)
    captureServerError(err, { context: 'changement de forfait' })
    return refus('Your plan was not changed. Please try again in a moment.', 502)
  }
}
