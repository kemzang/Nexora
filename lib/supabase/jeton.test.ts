import { describe, it, expect, vi, beforeEach } from 'vitest'

const getSession = vi.fn()
vi.mock('./client', () => ({ supabase: { auth: { getSession: () => getSession() } } }))

import { jetonSession, jetonEnregistre, CLE_SESSION } from './jeton'

const memoire: Record<string, string> = {}
beforeEach(() => {
  getSession.mockReset()
  for (const k of Object.keys(memoire)) delete memoire[k]
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoire[k] ?? null,
  })
})

describe('jetonSession', () => {
  it('rend le jeton de getSession quand il repond', async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'frais' } } })
    expect(await jetonSession(50)).toBe('frais')
  })

  it('ne reste pas bloque si getSession ne repond jamais (20 decembre)', async () => {
    getSession.mockReturnValue(new Promise(() => {}))
    memoire[CLE_SESSION] = JSON.stringify({
      access_token: 'enregistre',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    })
    expect(await jetonSession(20)).toBe('enregistre')
  })

  it('rend null si rien ne repond et que le jeton enregistre a expire', async () => {
    getSession.mockReturnValue(new Promise(() => {}))
    memoire[CLE_SESSION] = JSON.stringify({
      access_token: 'vieux',
      expires_at: Math.floor(Date.now() / 1000) - 10,
    })
    expect(await jetonSession(20)).toBeNull()
  })
})

describe('jetonEnregistre', () => {
  it('refuse un jeton qui expire dans les 30 secondes', () => {
    const maintenant = 1_000_000_000_000
    memoire[CLE_SESSION] = JSON.stringify({
      access_token: 'presque',
      expires_at: maintenant / 1000 + 10,
    })
    expect(jetonEnregistre(maintenant)).toBeNull()
  })
  it('rend null sans session enregistree', () => {
    expect(jetonEnregistre()).toBeNull()
  })
})
