import { beforeEach, describe, expect, it } from 'vitest'
import { oublierVerdicts, verifierSansAttendre, type Verdict } from './limite-debit'

const ok: Verdict = { allowed: true, remaining: 10, resetIn: 60 }
const refus: Verdict = { allowed: false, remaining: 0, resetIn: 42 }

describe('verifierSansAttendre', () => {
  beforeEach(() => oublierVerdicts())

  it("decide sans attendre le compteur partage", async () => {
    let resoudre!: (v: Verdict) => void
    const partage = () => new Promise<Verdict | null>((r) => (resoudre = r))
    const { verdict, miseAJour } = verifierSansAttendre('ip:default', () => ok, partage)
    // Le verdict est deja la, alors que le partage n'a pas repondu.
    expect(verdict.allowed).toBe(true)
    resoudre(ok)
    await miseAJour
  })

  it('applique un refus partage aux requetes suivantes', async () => {
    const t0 = 1_000_000
    const premier = verifierSansAttendre('ip:default', () => ok, async () => refus, t0)
    expect(premier.verdict.allowed).toBe(true)
    await premier.miseAJour

    const second = verifierSansAttendre('ip:default', () => ok, async () => refus, t0 + 1000)
    expect(second.verdict.allowed).toBe(false)
    expect(second.verdict.resetIn).toBe(42)
  })

  it('oublie le refus partage une fois sa fenetre passee', async () => {
    const t0 = 1_000_000
    await verifierSansAttendre('ip:default', () => ok, async () => refus, t0).miseAJour
    const apres = verifierSansAttendre('ip:default', () => ok, async () => ok, t0 + 43_000)
    expect(apres.verdict.allowed).toBe(true)
  })

  it('le compteur local refuse seul, meme sans verdict partage', () => {
    const { verdict } = verifierSansAttendre('ip:default', () => refus, async () => null)
    expect(verdict.allowed).toBe(false)
  })

  it("ne confond pas deux seaux d'une meme adresse", async () => {
    await verifierSansAttendre('ip:default', () => ok, async () => refus).miseAJour
    const autre = verifierSansAttendre('ip:autocomplete', () => ok, async () => ok)
    expect(autre.verdict.allowed).toBe(true)
  })

  it('une panne du partage ne rejette jamais la mise a jour', async () => {
    const { verdict, miseAJour } = verifierSansAttendre('ip:default', () => ok, async () => {
      throw new Error('Upstash injoignable')
    })
    expect(verdict.allowed).toBe(true)
    await expect(miseAJour).resolves.toBeUndefined()
  })
})
