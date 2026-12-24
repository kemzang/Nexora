import { beforeEach, describe, expect, it, vi } from 'vitest'

const dns = vi.hoisted(() => ({ mx: {} as Record<string, string[]>, appels: 0 }))
vi.mock('node:dns/promises', () => ({
  resolveMx: async (d: string) => {
    dns.appels++
    if (!dns.mx[d]) throw new Error('ENOTFOUND')
    return dns.mx[d].map((exchange) => ({ exchange, priority: 0 }))
  },
}))

import { estEmailJetable } from './emails-jetables'

beforeEach(() => {
  dns.mx = {}
  dns.appels = 0
})

it('reconnait les domaines jetables, sous-domaines et majuscules compris', async () => {
  expect(await estEmailJetable('eng592e1f0f5@niceground.shop')).toBe(true)
  expect(await estEmailJetable('A@YopMail.com')).toBe(true)
  expect(await estEmailJetable('a@boite.mailinator.com')).toBe(true)
})

it('laisse passer les vraies messageries sans interroger le DNS', async () => {
  for (const e of ['a@gmail.com', 'a@qq.com', 'a@outlook.com', 'a@proton.me']) {
    expect(await estEmailJetable(e)).toBe(false)
  }
  expect(dns.appels).toBe(0)
})

it('reconnait un nouveau nom branche sur un service jetable connu', async () => {
  dns.mx['nouveau-nom.example'] = ['mail.duckmail.sbs']
  dns.mx['entreprise.example'] = ['aspmx.l.google.com']
  expect(await estEmailJetable('a@nouveau-nom.example')).toBe(true)
  expect(await estEmailJetable('a@entreprise.example')).toBe(false)
})

it('laisse passer quand le DNS ne repond pas ou que l adresse manque', async () => {
  expect(await estEmailJetable('a@inconnu.example')).toBe(false)
  expect(await estEmailJetable(undefined)).toBe(false)
  expect(await estEmailJetable('sans-arobase')).toBe(false)
})

describe('domaines vus chez nous', () => {
  it('refuse echoplanck.com et son serveur de courrier', async () => {
    const { domaineListe } = await import('./emails-jetables')
    expect(domaineListe('echoplanck.com')).toBe(true)
    expect(domaineListe('mx.shadequark.com')).toBe(true)
    expect(domaineListe('gmail.com')).toBe(false)
  })
})
