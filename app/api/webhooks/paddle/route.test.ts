import crypto from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** De vrais evenements signes, face a une fausse base et un faux Paddle. */
type Ligne = Record<string, any>
const { base, erreurs } = vi.hoisted(() => {
  process.env.PADDLE_WEBHOOK_SECRET = 'secret-de-test'
  process.env.PADDLE_API_KEY = 'cle-de-test'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://base.test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_STARTER = 'pri_s'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_BUSINESS = 'pri_b'
  return { base: { abonnements: [] as Ligne[] }, erreurs: [] as Error[] }
})

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      const filtres: [string, unknown][] = []
      let modif: Ligne | null = null
      const lignes = () =>
        base.abonnements.filter((l) => filtres.every(([c, v]) => l[c] === v))
      const resultat = () => {
        const touchees = lignes()
        if (modif) touchees.forEach((l) => Object.assign(l, modif))
        return { data: touchees, error: null }
      }
      const q: Record<string, unknown> = {
        select: () => q,
        update: (m: Ligne) => ((modif = m), q),
        eq: (c: string, v: unknown) => (filtres.push([c, v]), q),
        limit: async () => resultat(),
        maybeSingle: async () => ({ data: lignes()[0] ?? null }),
        single: async () => ({
          data: { id: `plan-${filtres.find(([c]) => c === 'slug')?.[1]}`, tokens_per_month: 1 },
        }),
        insert: async (l: Ligne) => {
          if (table === 'user_subscriptions') base.abonnements.push({ ...l })
          return { error: null }
        },
        then: (suite: (v: unknown) => unknown) => suite(resultat()),
      }
      return q
    },
  }),
}))
vi.mock('@/lib/upstash-cache', () => ({ cacheDel: async () => undefined }))
vi.mock('@/lib/resend', () => ({ sendPaymentConfirmation: async () => undefined }))
vi.mock('@/lib/sentry', () => ({ captureServerError: (e: Error) => erreurs.push(e) }))

import { POST } from './route'

/** Les abonnements que connait le faux Paddle. */
const chezPaddle = new Map<string, { status: string; customer_id: string }>()
let panne = 0

const signer = (corps: string) =>
  crypto.createHmac('sha256', 'secret-de-test').update(`1:${corps}`).digest('hex')

function envoyer(event_type: string, data: Ligne) {
  const corps = JSON.stringify({ event_type, data })
  return POST(
    new Request('http://site.test/api/webhooks/paddle', {
      method: 'POST',
      body: corps,
      headers: { 'paddle-signature': `ts=1;h1=${signer(corps)}` },
    }) as never,
  )
}

function achat(id: string, prix: string, dollars: number, annonce: string, client = 'ctm_1') {
  chezPaddle.set(id, { status: 'active', customer_id: client })
  return envoyer('subscription.created', {
    id,
    status: 'active',
    customer_id: client,
    custom_data: { user_id: 'u1', plan: annonce },
    items: [
      { quantity: 1, price: { id: prix, unit_price: { amount: String(dollars * 100), currency_code: 'USD' } } },
    ],
  })
}

const renouveler = (id: string) =>
  envoyer('subscription.updated', {
    id,
    status: 'active',
    customer_id: 'ctm_1',
    next_billed_at: '2027-03-01T00:00:00Z',
  })

/** Paddle envoie cet evenement a chaque modification, prelevement ou non. */
const evenement = (id: string, prix: string, fin: string, plus: Ligne = {}) =>
  envoyer('subscription.updated', {
    id,
    status: 'active',
    customer_id: 'ctm_1',
    next_billed_at: fin,
    current_billing_period: { starts_at: '2027-01-08T00:00:00Z', ends_at: fin },
    items: [{ quantity: 1, price: { id: prix } }],
    ...plus,
  })

const actifs = () =>
  base.abonnements.filter((l) => l.status === 'active').map((l) => l.plan_id)

beforeEach(() => {
  base.abonnements.length = 0
  erreurs.length = 0
  chezPaddle.clear()
  panne = 0
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (panne > 0) {
      panne--
      throw new Error('reseau coupe')
    }
    const [, id, annuler] = /subscriptions\/([^/]+)(\/cancel)?$/.exec(url)!
    const abonnement = chezPaddle.get(id)
    if (!abonnement) return new Response('{}', { status: 404 })
    if (annuler) {
      expect(JSON.parse(String(init.body))).toEqual({ effective_from: 'immediately' })
      abonnement.status = 'canceled'
    }
    return Response.json({ data: abonnement })
  })
})

describe('webhook Paddle : le forfait active', () => {
  it('un achat normal active le forfait achete', async () => {
    expect((await achat('sub_1', 'pri_b', 30, 'business')).status).toBe(200)
    expect(actifs()).toEqual(['plan-business'])
    expect(erreurs).toHaveLength(0)
  })

  it('payer Starter en annoncant Business donne Starter, et le signale', async () => {
    await achat('sub_1', 'pri_s', 5, 'business')
    expect(actifs()).toEqual(['plan-starter'])
    expect(erreurs).toHaveLength(1)
  })
})

describe('webhook Paddle : changer de forfait', () => {
  it("arrete l'ancien abonnement, et lui seul", async () => {
    await achat('sub_1', 'pri_s', 5, 'starter')
    await achat('sub_2', 'pri_b', 30, 'business')
    expect(chezPaddle.get('sub_1')?.status).toBe('canceled')
    expect(chezPaddle.get('sub_2')?.status).toBe('active')
    expect(actifs()).toEqual(['plan-business'])
    expect(erreurs).toHaveLength(0)
  })

  it('le meme evenement recu deux fois ne change rien', async () => {
    await achat('sub_1', 'pri_s', 5, 'starter')
    await achat('sub_1', 'pri_s', 5, 'starter')
    expect(chezPaddle.get('sub_1')?.status).toBe('active')
    expect(actifs()).toEqual(['plan-starter'])
  })

  it('une coupure est retentee, une panne durable est signalee', async () => {
    await achat('sub_1', 'pri_s', 5, 'starter')
    panne = 1
    await achat('sub_2', 'pri_b', 30, 'business')
    expect(chezPaddle.get('sub_1')?.status).toBe('canceled')

    panne = 99
    await achat('sub_3', 'pri_s', 5, 'starter')
    expect(chezPaddle.get('sub_2')?.status).toBe('active')
    expect(actifs()).toEqual(['plan-starter'])
    expect(erreurs).toHaveLength(1)
  })

  it("n'arrete jamais l'abonnement d'un autre client", async () => {
    await achat('sub_1', 'pri_b', 30, 'business', 'ctm_victime')
    await achat('sub_2', 'pri_s', 5, 'starter', 'ctm_autre')
    expect(chezPaddle.get('sub_1')?.status).toBe('active')
    expect(erreurs).toHaveLength(1)
  })

  it('un ancien qui se renouvelle ne revient pas, et il est arrete', async () => {
    await achat('sub_1', 'pri_s', 5, 'starter')
    panne = 99
    await achat('sub_2', 'pri_b', 30, 'business')
    panne = 0
    await renouveler('sub_1')
    expect(actifs()).toEqual(['plan-business'])
    expect(chezPaddle.get('sub_1')?.status).toBe('canceled')
  })

  it('un renouvellement normal prolonge le forfait', async () => {
    await achat('sub_1', 'pri_b', 30, 'business')
    await renouveler('sub_1')
    expect(actifs()).toEqual(['plan-business'])
    expect(base.abonnements[0].current_period_end).toBe('2027-03-01T00:00:00.000Z')
    expect(chezPaddle.get('sub_1')?.status).toBe('active')
  })

  it('un abonnement coupe puis repris redevient actif', async () => {
    await achat('sub_1', 'pri_b', 30, 'business')
    base.abonnements[0].status = 'cancelled'
    await renouveler('sub_1')
    expect(actifs()).toEqual(['plan-business'])
  })
})

describe('webhook Paddle : descendre de forfait', () => {
  const FIN = '2027-01-08T00:00:00.000Z'
  const DEBUT = '2026-12-08T00:00:00.000Z'
  beforeEach(async () => {
    await achat('sub_1', 'pri_b', 30, 'business')
    Object.assign(base.abonnements[0], { current_period_start: DEBUT, current_period_end: FIN })
  })

  it('le forfait paye reste jusqu au prelevement, puis change', async () => {
    await evenement('sub_1', 'pri_s', FIN)
    expect(actifs()).toEqual(['plan-business'])

    await evenement('sub_1', 'pri_s', '2027-02-08T00:00:00Z')
    expect(actifs()).toEqual(['plan-starter'])
    expect(base.abonnements[0].current_period_start).toBe('2027-01-08T00:00:00.000Z')
    expect(base.abonnements[0].current_period_end).toBe('2027-02-08T00:00:00.000Z')
  })

  it('couper puis reprendre le renouvellement ne rend pas les credits', async () => {
    await evenement('sub_1', 'pri_b', FIN, {
      next_billed_at: null,
      scheduled_change: { action: 'cancel' },
    })
    expect(base.abonnements[0]).toMatchObject({ current_period_start: DEBUT, cancel_at_period_end: true })
    await evenement('sub_1', 'pri_b', FIN)
    expect(base.abonnements[0]).toMatchObject({ current_period_start: DEBUT, cancel_at_period_end: false })
  })

  it('un tarif inconnu au renouvellement garde le forfait', async () => {
    await evenement('sub_1', 'pri_ancien', '2027-02-08T00:00:00Z')
    expect(actifs()).toEqual(['plan-business'])
  })
})
