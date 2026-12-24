import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { signatureValide } from './webhook-supabase'

const brut = Buffer.from('cle-de-test-du-crochet').toString('base64')
const secret = `v1,whsec_${brut}`
const signer = (id: string, t: string, corps: string) =>
  'v1,' + createHmac('sha256', Buffer.from(brut, 'base64')).update(`${id}.${t}.${corps}`).digest('base64')

describe('signatureValide', () => {
  const maintenant = 1_800_000_000_000
  const t = String(maintenant / 1000)
  const corps = '{"user":{"email":"a@b.c"}}'

  it('accepte une signature juste', () => {
    expect(signatureValide(secret, { id: 'm1', horodatage: t, signature: signer('m1', t, corps) }, corps, maintenant)).toBe(true)
  })

  it('refuse un corps modifie', () => {
    expect(signatureValide(secret, { id: 'm1', horodatage: t, signature: signer('m1', t, corps) }, corps + ' ', maintenant)).toBe(false)
  })

  it('refuse un message trop ancien (rejeu)', () => {
    const vieux = String(maintenant / 1000 - 600)
    expect(signatureValide(secret, { id: 'm1', horodatage: vieux, signature: signer('m1', vieux, corps) }, corps, maintenant)).toBe(false)
  })

  it('refuse sans en-tetes', () => {
    expect(signatureValide(secret, { id: null, horodatage: t, signature: 'v1,xx' }, corps, maintenant)).toBe(false)
  })
})
