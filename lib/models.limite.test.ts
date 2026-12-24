import { describe, expect, it } from 'vitest'

import { PLANS, getEffectiveTokenLimit } from './models'

describe('getEffectiveTokenLimit', () => {
  it('renvoie la limite du plan', () => {
    expect(getEffectiveTokenLimit('pro')).toBe(PLANS.pro.tokensPerMonth)
  })
  it('retombe sur le plan gratuit pour un identifiant inconnu au lieu de planter', () => {
    expect(getEffectiveTokenLimit('ancienne-offre' as any)).toBe(PLANS.free.tokensPerMonth)
  })
})
