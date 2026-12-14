import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** Qui a droit aux credits offerts. */
const base = vi.hoisted(() => ({
  email: 'a@gmail.com',
  creeLe: '2027-02-01T00:00:00Z',
  bloque: false,
  machines: [] as { machine_id: string }[],
  panne: false,
}))

vi.mock('./upstash-cache', () => ({
  cacheGet: async () => null,
  cacheSet: async () => {},
  cacheDel: async () => {},
}))
vi.mock('node:dns/promises', () => ({ resolveMx: async () => [] }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      admin: {
        getUserById: async () =>
          base.panne
            ? { data: null, error: new Error('hs') }
            : { data: { user: { email: base.email, created_at: base.creeLe } }, error: null },
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            base.panne
              ? { data: null, error: new Error('hs') }
              : { data: { free_quota_blocked: base.bloque }, error: null },
          limit: async () =>
            table === 'machine_accounts' ? { data: base.machines, error: null } : { data: [] },
        }),
      }),
    }),
  }),
}))

const raison = async () => {
  vi.resetModules()
  return (await import('./machineAccounts')).raisonBlocageGratuit(null, 'u')
}

beforeEach(() =>
  Object.assign(base, {
    email: 'a@gmail.com',
    creeLe: '2027-02-01T00:00:00Z',
    bloque: false,
    machines: [],
    panne: false,
  }),
)
afterEach(() => vi.unstubAllEnvs())

it('refuse les credits a une adresse jetable, meme ancienne', async () => {
  Object.assign(base, { email: 'x@niceground.shop', creeLe: '2026-01-01T00:00:00Z' })
  expect(await raison()).toBe('disposable')
})

it('garde la limite par machine', async () => {
  base.bloque = true
  expect(await raison()).toBe('machine')
})

it('sans la date, un compte jamais lie garde ses credits', async () => {
  expect(await raison()).toBe(null)
})

it('avec la date, seuls les nouveaux comptes jamais lies sont refuses', async () => {
  vi.stubEnv('FREE_CREDITS_REQUIRE_EDITOR_SINCE', '2027-01-01')
  expect(await raison()).toBe('unlinked')
  base.machines = [{ machine_id: 'm' }]
  expect(await raison()).toBe(null)
  base.machines = []
  base.creeLe = '2026-12-01T00:00:00Z'
  expect(await raison()).toBe(null)
})

it('une panne ne prive personne de ses credits', async () => {
  vi.stubEnv('FREE_CREDITS_REQUIRE_EDITOR_SINCE', '2027-01-01')
  base.panne = true
  expect(await raison()).toBe(null)
})
