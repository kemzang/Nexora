import { describe, expect, it, vi, afterEach } from 'vitest'
import {
  domaineVerifie,
  normaliserDomaine,
  nouveauJetonDomaine,
  PREFIXE_TXT,
} from './domaines'

afterEach(() => { vi.restoreAllMocks() })

describe('normalisation d’un domaine', () => {
  it('accepte ce que les gens tapent reellement', () => {
    // Refuser une saisie correcte sur un point final ou un schema colle
    // ferait perdre du temps pour rien.
    for (const brut of ['Example.COM', 'https://example.com/', 'example.com.', 'example.com:443']) {
      expect(normaliserDomaine(brut)).toBe('example.com')
    }
  })

  it('accepte une adresse complete et n’en garde que le domaine', () => {
    expect(normaliserDomaine('bryan@example.com')).toBe('example.com')
  })

  it('garde les sous-domaines', () => {
    expect(normaliserDomaine('eu.corp.example.com')).toBe('eu.corp.example.com')
  })

  it('refuse ce qui n’est pas un domaine', () => {
    for (const mauvais of ['', 'localhost', 'exemple', '-exemple.com', 'exemple-.com', 'ex emple.com']) {
      expect(normaliserDomaine(mauvais)).toBeNull()
    }
  })
})

describe('jeton de preuve', () => {
  it('est different a chaque fois', () => {
    expect(nouveauJetonDomaine()).not.toBe(nouveauJetonDomaine())
  })

  it('est reconnaissable dans une zone DNS', () => {
    // Un administrateur systeme doit comprendre d'un coup d'oeil ce que fait
    // cet enregistrement dans sa zone, des mois plus tard.
    expect(nouveauJetonDomaine()).toMatch(/^nexora-domain-verify=[0-9a-f]{32}$/)
  })
})

describe('verification DNS', () => {
  function repondre(valeurs: string[]) {
    return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ Answer: valeurs.map((v) => ({ data: `"${v}"` })) }),
    } as Response)
  }

  it('interroge le bon nom', async () => {
    const f = repondre(['peu importe'])
    await domaineVerifie('example.com', 'jeton')
    expect(String(f.mock.calls[0][0])).toContain(`${PREFIXE_TXT}.example.com`)
  })

  it('reconnait la preuve publiee, au milieu d’autres enregistrements', () => {
    repondre(['v=spf1 include:_spf.google.com ~all', 'nexora-domain-verify=abc'])
    return expect(domaineVerifie('example.com', 'nexora-domain-verify=abc')).resolves.toBe(true)
  })

  it('refuse quand la preuve n’y est pas', () => {
    repondre(['v=spf1 ~all'])
    return expect(domaineVerifie('example.com', 'nexora-domain-verify=abc')).resolves.toBe(false)
  })

  it('refuse un jeton qui ressemble sans etre le bon', () => {
    repondre(['nexora-domain-verify=abcd'])
    return expect(domaineVerifie('example.com', 'nexora-domain-verify=abc')).resolves.toBe(false)
  })

  it('ne conclut pas au succes quand le DNS est injoignable', async () => {
    // Deux resolveurs muets donnent une liste vide. Traiter ca comme une
    // reussite laisserait revendiquer n'importe quel domaine en coupant le
    // reseau.
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('reseau'))
    await expect(domaineVerifie('example.com', 'jeton')).resolves.toBe(false)
  })
})
