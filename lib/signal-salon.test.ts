import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { afterEach, expect, it, vi } from 'vitest'

import { delaiDeLecture } from './signal-salon'
import { signalerSalon } from './signaler-salon'

afterEach(() => vi.unstubAllGlobals())

it('le signal dit quoi relire, jamais ce qui a ete ecrit', async () => {
  const appel = vi.fn(async (..._a: unknown[]) => new Response(null, { status: 202 }))
  vi.stubGlobal('fetch', appel)
  await signalerSalon('r1', 'messages')
  const [url, options] = appel.mock.calls[0] as [string, RequestInit]
  expect(url).toMatch(/\/realtime\/v1\/api\/broadcast$/)
  expect(JSON.parse(options.body as string)).toEqual({
    messages: [
      { topic: 'salon:r1', event: 'nouveau', payload: { quoi: 'messages' }, private: false },
    ],
  })
})

it('un signal qui echoue ne fait pas echouer l\'envoi du message', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new Error('hs')
  })
  await expect(signalerSalon('r1', 'membres')).resolves.toBeUndefined()
})

it('lit vite pendant une conversation, lentement dans un salon calme', () => {
  const t = Date.parse('2027-01-01T12:00:00Z')
  const ilYA = (s: number) => new Date(t - s * 1000).toISOString()
  expect(delaiDeLecture(ilYA(5), t)).toBe(1_000)
  expect(delaiDeLecture(ilYA(120), t)).toBe(2_500)
  expect(delaiDeLecture(ilYA(3_600), t)).toBe(5_000)
  // Curseur illisible : le rythme normal, pas une boucle sans pause.
  expect(delaiDeLecture('n/a', t)).toBe(1_000)
})

it('aucune page ne s\'abonne aux changements de la base', () => {
  // Une seule page ouverte suffisait a la faire interroger sans arret.
  const fichiers = execSync('git ls-files app components hooks', { encoding: 'utf8' })
    .split('\n')
    .filter((f) => /\.tsx?$/.test(f))
  expect(fichiers.length).toBeGreaterThan(50)
  const fautifs = fichiers.filter((f) => {
    try {
      return readFileSync(f, 'utf8').includes('postgres_changes')
    } catch {
      return false
    }
  })
  expect(fautifs).toEqual([])
})
