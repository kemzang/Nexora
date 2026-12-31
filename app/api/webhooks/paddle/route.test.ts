import crypto from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Un vrai evenement signe, de la requete jusqu'a la ligne ecrite en base. */
const { inseres, erreurs } = vi.hoisted(() => {
  process.env.PADDLE_WEBHOOK_SECRET = 'secret-de-test'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://base.test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_STARTER = 'pri_s'
  process.env.NEXT_PUBLIC_PADDLE_PRICE_BUSINESS = 'pri_b'
  return { inseres: [] as Record<string, unknown>[], erreurs: [] as unknown[] }
})

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      let slug = ''
      const q: Record<string, unknown> = {
        select: () => q,
        update: () => q,
        eq: (colonne: string, valeur: string) => {
          if (colonne === 'slug') slug = valeur
          return q
        },
        limit: async () => ({ data: [] }),
        single: async () => ({ data: { id: `plan-${slug}`, tokens_per_month: 1 } }),
        insert: async (ligne: Record<string, unknown>) => {
          inseres.push(ligne)
          return { error: null }
        },
        then: (suite: (v: unknown) => unknown) => suite({ error: null }),
      }
      return q
    },
  }),
}))
vi.mock('@/lib/upstash-cache', () => ({ cacheDel: async () => undefined }))
vi.mock('@/lib/resend', () => ({ sendPaymentConfirmation: async () => undefined }))
vi.mock('@/lib/sentry', () => ({ captureServerError: (e: unknown) => erreurs.push(e) }))

import { POST } from './route'

async function achat(prix: string, dollars: number, annonce: string) {
  const corps = JSON.stringify({
    event_type: 'subscription.created',
    data: {
      id: 'sub_1',
      status: 'active',
      custom_data: { user_id: 'u1', plan: annonce },
      items: [
        { quantity: 1, price: { id: prix, unit_price: { amount: String(dollars * 100), currency_code: 'USD' } } },
      ],
    },
  })
  const h1 = crypto.createHmac('sha256', 'secret-de-test').update(`1:${corps}`).digest('hex')
  return POST(
    new Request('http://site.test/api/webhooks/paddle', {
      method: 'POST',
      body: corps,
      headers: { 'paddle-signature': `ts=1;h1=${h1}` },
    }) as never,
  )
}

describe('webhook Paddle', () => {
  beforeEach(() => {
    inseres.length = 0
    erreurs.length = 0
  })

  it('un achat normal active le forfait achete', async () => {
    expect((await achat('pri_b', 30, 'business')).status).toBe(200)
    expect(inseres.map((l) => l.plan_id)).toEqual(['plan-business'])
    expect(erreurs).toHaveLength(0)
  })

  it('payer Starter en annoncant Business donne Starter, et le signale', async () => {
    await achat('pri_s', 5, 'business')
    expect(inseres.map((l) => l.plan_id)).toEqual(['plan-starter'])
    expect(erreurs).toHaveLength(1)
  })
})
