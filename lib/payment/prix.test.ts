import { describe, expect, it } from 'vitest'
import { PLANS, type PlanId } from '../models'
import { montantMinimal, montantSuffisant, PRIX_EUR } from './prix'

describe('prix des plans', () => {
  it("refuse un Enterprise paye un franc CFA", () => {
    expect(montantSuffisant('enterprise', 'XAF', 1)).toBe(false)
    expect(montantSuffisant('enterprise', 'EUR', 80)).toBe(false)
    expect(montantSuffisant('enterprise', 'EUR', 300)).toBe(true)
  })

  it('accepte le vrai prix, avec une petite marge', () => {
    expect(montantSuffisant('pro', 'EUR', 12)).toBe(true)
    expect(montantSuffisant('pro', 'XAF', 7_872)).toBe(true) // 12 * 655.957
    expect(montantSuffisant('pro', 'XAF', 7_500)).toBe(true) // -4,7 %
    expect(montantSuffisant('pro', 'XAF', 6_000)).toBe(false)
  })

  it('refuse au moindre doute', () => {
    expect(montantSuffisant('pro', undefined, 12)).toBe(false)
    expect(montantSuffisant('pro', 'EUR', 'abc')).toBe(false)
    expect(montantSuffisant('inconnu', 'EUR', 1000)).toBe(false)
    expect(montantSuffisant('pro', 'JPY', 100000)).toBe(false)
    expect(montantMinimal('free', 'EUR')).toBeNull()
  })

  it('suit les prix affiches', () => {
    for (const [plan, prix] of Object.entries(PRIX_EUR)) {
      const sieges = plan === 'enterprise' ? 10 : 1
      expect(prix).toBe(PLANS[plan as PlanId].price * sieges)
    }
  })
})
