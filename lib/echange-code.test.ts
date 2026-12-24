import { describe, expect, it, vi } from 'vitest'

import { echangerCodeUneFois } from './echange-code'

function memoire() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const reponse = (status: number, corps: unknown) =>
  ({ ok: status < 400, status, json: async () => corps }) as Response

describe('echangerCodeUneFois', () => {
  it('rend la cle et la garde pour un rechargement', async () => {
    const s = memoire()
    const envoyer = vi.fn(async () => reponse(200, { access_token: 'nxr_abc' }))
    expect(await echangerCodeUneFois('c1', 'st', s, envoyer as any)).toEqual({ ok: true, cle: 'nxr_abc' })
    // Rechargement : le code est deja consomme cote serveur, on ne le renvoie pas.
    expect(await echangerCodeUneFois('c1', 'st', s, envoyer as any)).toEqual({ ok: true, cle: 'nxr_abc' })
    expect(envoyer).toHaveBeenCalledTimes(1)
  })

  it('explique quoi faire quand le lien a deja servi', async () => {
    const r = await echangerCodeUneFois('c2', null, memoire(), (async () => reponse(400, { error: 'Code invalide ou expiré' })) as any)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/already been used or has expired/)
  })

  it('signale une coupure reseau', async () => {
    const r = await echangerCodeUneFois('c3', null, memoire(), (async () => { throw new Error('offline') }) as any)
    expect(r).toEqual({ ok: false, message: expect.stringMatching(/Connection error/) })
  })
})
