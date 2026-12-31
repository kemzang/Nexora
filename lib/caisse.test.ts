import { describe, expect, it } from 'vitest'
import { formaterMontant, lireMontants, prochaineEcheance } from './caisse'

const evenement = {
  currency_code: 'USD',
  customer: { address: { country_code: 'CM' } },
  totals: { subtotal: 12, tax: 2.31, total: 14.31, discount: 0 },
  recurring_totals: { subtotal: 12, tax: 2.31, total: 14.31 },
}

describe('montants de la caisse', () => {
  it('reprend les montants de Paddle sans les recalculer', () => {
    expect(lireMontants(evenement)).toEqual({
      devise: 'USD', sousTotal: 12, remise: 0, taxe: 2.31, total: 14.31, ensuite: 14.31, pays: 'CM',
    })
  })

  it('distingue le premier paiement des suivants quand une remise expire', () => {
    const m = lireMontants({ ...evenement, totals: { subtotal: 12, tax: 1.85, total: 11.45, discount: 2.4 } })
    expect(m).toMatchObject({ remise: 2.4, total: 11.45, ensuite: 14.31 })
  })

  it('accepte un total nul et des nombres en texte', () => {
    expect(lireMontants({ currency_code: 'EUR', totals: { subtotal: '0', total: '0' } })).toMatchObject({
      total: 0, taxe: 0, ensuite: 0, pays: null,
    })
  })

  it.each([undefined, null, {}, 'x', { totals: {} }, { currency_code: 'USD', totals: { subtotal: 1, total: 'abc' } }, { totals: { subtotal: 1, total: 1 } }])(
    'ignore un evenement sans total exploitable (%j)',
    (data) => expect(lireMontants(data)).toBeNull(),
  )

  it('ecrit le montant dans la langue du client', () => {
    expect(formaterMontant(14.31, 'USD', 'en')).toBe('$14.31')
    expect(formaterMontant(14.31, 'USD', 'fr').replace(/\s/g, ' ')).toBe('14,31 $')
    expect(formaterMontant(5, '??', 'fr')).toBe('5.00 ??')
  })

  it.each([
    [2026, 11, 31, 2027, 0, 31],
    [2027, 0, 31, 2027, 1, 28],
    [2028, 0, 30, 2028, 1, 29],
    [2027, 4, 15, 2027, 5, 15],
  ])('echeance un mois apres le %i-%i-%i', (a, m, j, a2, m2, j2) => {
    expect(prochaineEcheance(new Date(a, m, j))).toEqual(new Date(a2, m2, j2))
  })
})
