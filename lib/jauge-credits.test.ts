import { expect, it } from 'vitest'

import { jaugeCredits } from './jauge-credits'

it('un compte jamais active n\'a rien consomme, et ne recoit aucune alerte', () => {
  expect(jaugeCredits({ limite: 500_000, utilises: 0, bloque: true })).toEqual({
    utilises: 0,
    restant: 0,
    pourcent: 0,
    alerte: null,
  })
})

it('un compte neuf et actif a tous ses credits', () => {
  expect(jaugeCredits({ limite: 500_000, utilises: 0 })).toEqual({
    utilises: 0,
    restant: 500_000,
    pourcent: 0,
    alerte: null,
  })
})

it('previent pres de la limite, et dit quand elle est atteinte', () => {
  expect(jaugeCredits({ limite: 100, utilises: 80 }).alerte).toBeNull()
  expect(jaugeCredits({ limite: 100, utilises: 85 }).alerte).toBe('proche')
  // 99,9 % s'arrondit a 100, mais il reste des credits.
  expect(jaugeCredits({ limite: 1000, utilises: 999 }).alerte).toBe('proche')
  expect(jaugeCredits({ limite: 100, utilises: 130 })).toEqual({
    utilises: 130,
    restant: 0,
    pourcent: 100,
    alerte: 'epuise',
  })
})

it('ne divise pas par zero', () => {
  expect(jaugeCredits({ limite: 0, utilises: 0 }).pourcent).toBe(0)
})
