import { describe, expect, it } from 'vitest'
import { retourConnexion, suffixeRetour } from './retourConnexion'

const O = 'https://nexoracoding.com'
const lire = (q: string) => retourConnexion(new URLSearchParams(q), O)
const avec = (nom: string, v: string) => lire(`${nom}=${encodeURIComponent(v)}`)

describe('retour apres connexion', () => {
  it('ramene a la caisse, a l invitation et au salon', () => {
    expect(avec('redirect', '/checkout?plan=pro')).toBe('/checkout?plan=pro')
    expect(avec('next', '/invite/abc')).toBe('/invite/abc')
    expect(avec('return', '/collab/12?token=xyz')).toBe('/collab/12?token=xyz')
  })

  it('accepte une adresse complete de notre site (page de retour des editeurs)', () => {
    expect(avec('redirect', `${O}/auth/continue-redirect?a=1&b=2`)).toBe('/auth/continue-redirect?a=1&b=2')
  })

  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'https://faux.com', '//faux.com',
    '/\\faux.com', '\\\\faux.com', `${O}//faux.com`, `${O}.faux.com/x`, 'https://nexoracoding.com@faux.com',
    'http://nexoracoding.com/x', '/auth/login?redirect=/x', '/auth/register', 'http://',
  ])('refuse %s', (v) => expect(avec('redirect', v)).toBeNull())

  it('ne renvoie rien sans destination', () => {
    expect(lire('')).toBeNull()
    expect(lire('redirect=')).toBeNull()
    expect(suffixeRetour(new URLSearchParams(''), O)).toBe('')
  })

  it('garde la destination entre connexion et inscription', () => {
    const s = suffixeRetour(new URLSearchParams({ next: '/invite/a?b=1' }), O)
    expect(retourConnexion(new URLSearchParams(s), O)).toBe('/invite/a?b=1')
  })
})
