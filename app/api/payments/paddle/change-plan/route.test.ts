import { beforeEach, describe, expect, it, vi } from 'vitest'

const { etat } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://base.test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'
  process.env.PADDLE_API_KEY = 'cle-de-test'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_STARTER = 'pri_s'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_PRO = 'pri_p'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_BUSINESS = 'pri_b'
  return { etat: { ligne: null as any, paddle: null as any, envois: [] as any[], panne: false } }
})

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => {
    const q: any = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: etat.ligne }),
    }
    return {
      auth: { getUser: async (j: string) => ({ data: { user: j === 'bon' ? { id: 'u1' } : null } }) },
      from: () => q,
    }
  },
}))
vi.mock('@/lib/sentry', () => ({ captureServerError: () => undefined }))

import { GET, POST } from './route'

const dans = (ms: number) => new Date(Date.now() + ms).toISOString()
const JOUR = 86_400_000

function requete(plan?: unknown, jeton = 'bon') {
  return new Request('http://site.test/api/payments/paddle/change-plan', {
    method: plan === undefined ? 'GET' : 'POST',
    headers: { authorization: `Bearer ${jeton}` },
    body: plan === undefined ? undefined : JSON.stringify({ plan }),
  }) as never
}
const demander = async (plan: unknown, jeton?: string) => {
  const r = await POST(requete(plan, jeton))
  return { code: r.status, ...(await r.json()) }
}

beforeEach(() => {
  const fin = dans(10 * JOUR)
  etat.ligne = {
    stripe_subscription_id: 'paddle_sub_1',
    current_period_end: fin,
    cancel_at_period_end: false,
    subscription_plans: { slug: 'pro' },
  }
  etat.paddle = {
    status: 'active',
    scheduled_change: null,
    current_billing_period: { ends_at: fin },
    items: [{ quantity: 1, price: { id: 'pri_p' } }],
  }
  etat.envois = []
  etat.panne = false
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (etat.panne) throw new Error('reseau coupe')
    if (init.method === 'PATCH') {
      const corps = JSON.parse(String(init.body))
      etat.envois.push(corps)
      etat.paddle.items = [{ quantity: 1, price: { id: corps.items[0].price_id } }]
    }
    return Response.json({ data: etat.paddle })
  })
})

describe('passer a un forfait inferieur', () => {
  it('programme Starter sans rien facturer, puis permet de rester sur Pro', async () => {
    expect(await demander('starter')).toEqual({ code: 200, success: true, prevu: 'starter' })
    expect(etat.envois).toEqual([
      { items: [{ price_id: 'pri_s', quantity: 1 }], proration_billing_mode: 'do_not_bill' },
    ])
    expect(await (await GET(requete())).json()).toEqual({ possible: true, prevu: 'starter' })

    expect(await demander('pro')).toEqual({ code: 200, success: true, prevu: null })
    expect(await (await GET(requete())).json()).toEqual({ possible: true, prevu: null })
  })

  it('deux clics ne programment qu une fois', async () => {
    await demander('starter')
    await demander('starter')
    expect(etat.envois).toHaveLength(1)
  })

  it.each(['business', 'enterprise', 'free', '', null, 42, { a: 1 }, 'constructor'])(
    'refuse %j : jamais de forfait plus cher sans paiement',
    async (plan) => {
      expect((await demander(plan)).code).toBe(400)
      expect(etat.envois).toHaveLength(0)
    },
  )

  it('refuse un compte non connecte', async () => {
    expect((await demander('starter', 'faux')).code).toBe(401)
  })

  it.each([
    ['sans abonnement', () => (etat.ligne = null)],
    ['offert, sans Paddle', () => (etat.ligne.stripe_subscription_id = null)],
    ['periode finie', () => (etat.ligne.current_period_end = dans(-1000))],
    ['equipe Enterprise', () => (etat.ligne.subscription_plans.slug = 'enterprise')],
  ])('%s : rien a changer', async (_nom, preparer) => {
    preparer()
    expect((await demander('starter')).code).toBe(404)
    expect((await (await GET(requete())).json()).possible).toBe(false)
  })

  it.each([
    ['renouvellement coupe', () => (etat.ligne.cancel_at_period_end = true)],
    ['arret prevu chez Paddle', () => (etat.paddle.scheduled_change = { action: 'cancel' })],
    ['paiement en retard', () => (etat.paddle.status = 'past_due')],
    [
      'prelevement dans 20 minutes',
      () => (etat.ligne.current_period_end = etat.paddle.current_billing_period.ends_at = dans(20 * 60_000)),
    ],
    [
      'prelevement deja fait, base pas encore a jour',
      () => (etat.paddle.current_billing_period.ends_at = dans(40 * JOUR)),
    ],
  ])('%s : refuse sans toucher a Paddle', async (_nom, preparer) => {
    preparer()
    const r = await demander('starter')
    expect(r.code).toBe(409)
    expect(r.error).toBeTruthy()
    expect(etat.envois).toHaveLength(0)
  })

  it('une panne de Paddle est dite sans detail interne', async () => {
    etat.panne = true
    const r = await demander('starter')
    expect(r.code).toBe(502)
    expect(r.error).not.toMatch(/paddle|reseau/i)
  })
})
