import { describe, expect, it } from 'vitest'

import { appelsDepuis, consommationDepuis, lignesDeConsommation, TAILLE_DE_PAGE } from './consommation'

/** Faux client Supabase : `n` lignes de 10 crédits, servies par pages de 1 000. */
function client(n: number, rpc: { data: unknown; error: unknown } = { data: null, error: { message: 'absente' } }) {
  const lignes = Array.from({ length: n }, (_, i) => ({ tokens_total: 10, tokens_input: null, started_at: String(i) }))
  const pages: number[] = []
  const requete: any = {
    select: (_c: string, opts?: { count?: string; head?: boolean }) => {
      requete.head = opts?.head
      return requete
    },
    eq: () => requete,
    gte: () => requete,
    order: () => requete,
    range: (a: number, b: number) => {
      pages.push(a)
      return Promise.resolve({ data: lignes.slice(a, b + 1), error: null })
    },
    then: (ok: (v: unknown) => unknown) => ok({ count: n, error: null }),
  }
  return {
    pages,
    from: () => requete,
    rpc: async () => rpc,
  } as any
}

describe('lecture de la consommation au-delà de 1 000 lignes', () => {
  it('lit toutes les lignes, page par page', async () => {
    const c = client(2500)
    const lignes = await lignesDeConsommation(c, 'u', '2026-12-01', 'tokens_total')
    expect(lignes).toHaveLength(2500)
    expect(c.pages).toEqual([0, TAILLE_DE_PAGE, 2 * TAILLE_DE_PAGE])
  })

  it('préfère la somme faite par la base', async () => {
    const c = client(5, { data: 35_773_219, error: null })
    expect(await consommationDepuis(c, 'u', '2026-12-01')).toBe(35_773_219)
    expect(c.pages).toEqual([])
  })

  it('sans la fonction SQL, additionne toutes les pages et pas seulement la première', async () => {
    expect(await consommationDepuis(client(3200), 'u', '2026-12-01')).toBe(32_000)
  })

  it('compte les appels par la base, sans plafond', async () => {
    expect(await appelsDepuis(client(4321), 'u', '2026-12-01', 'chat')).toBe(4321)
  })
})
