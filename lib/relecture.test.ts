import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { relireSiVisible } from './relecture'

const page = () => {
  let suivi: (() => void) | null = null
  return {
    hidden: false,
    addEventListener: (_: string, f: any) => { suivi = f },
    removeEventListener: () => { suivi = null },
    changer(cachee: boolean) {
      this.hidden = cachee
      suivi?.()
    },
  }
}
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

it('ne lit rien dans un onglet cache, et relit des le retour', async () => {
  const doc = page()
  const lire = vi.fn(async () => {})
  const arreter = relireSiVisible(lire, 1_000, doc as any)
  await vi.advanceTimersByTimeAsync(2_000)
  expect(lire).toHaveBeenCalledTimes(2)
  doc.changer(true)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(lire).toHaveBeenCalledTimes(2)
  doc.changer(false)
  expect(lire).toHaveBeenCalledTimes(3)
  arreter()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(lire).toHaveBeenCalledTimes(3)
})

it('n\'empile pas les lectures quand la base est lente, et survit a une erreur', async () => {
  let finir: () => void = () => {}
  const lire = vi.fn(() => new Promise<void>((_, non) => { finir = () => non(new Error('hs')) }))
  relireSiVisible(lire, 1_000, page() as any)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(lire).toHaveBeenCalledTimes(1)
  finir()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(lire).toHaveBeenCalledTimes(2)
})
