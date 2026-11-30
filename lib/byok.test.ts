import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { randomBytes } from 'crypto'
import {
  chiffrer,
  dechiffrer,
  estFournisseurByok,
  quatreDerniers,
} from './byok'

const CLEF = randomBytes(32).toString('base64')

beforeEach(() => {
  process.env.BYOK_ENCRYPTION_KEY = CLEF
})
afterEach(() => {
  delete process.env.BYOK_ENCRYPTION_KEY
})

describe('clefs fournisseur confiees par un client', () => {
  it('se dechiffre a l’identique', () => {
    const clair = 'sk-ant-api03-exemple-de-clef-assez-longue'
    expect(dechiffrer(chiffrer(clair))).toBe(clair)
  })

  it('ne laisse jamais apparaitre le secret dans la valeur stockee', () => {
    const clair = 'sk-ant-api03-motif-reconnaissable'
    const stocke = chiffrer(clair)
    expect(stocke).not.toContain('sk-ant')
    expect(stocke).not.toContain('motif-reconnaissable')
  })

  it('produit un resultat different a chaque appel', () => {
    // IV aleatoire. Sans cela, deux equipes utilisant la meme clef auraient
    // la meme valeur en base — et une comparaison suffirait a le deduire.
    const clair = 'sk-identique'
    expect(chiffrer(clair)).not.toBe(chiffrer(clair))
  })

  describe('integrite', () => {
    it('refuse une valeur alteree au lieu de rendre n’importe quoi', () => {
      // C'est le role du tag GCM. Mieux vaut un appel qui echoue qu'une clef
      // silencieusement corrompue envoyee a un fournisseur.
      const stocke = chiffrer('sk-ant-api03-exemple')
      const [iv, tag, chiffre] = stocke.split('.')
      const altere = Buffer.from(chiffre, 'base64url')
      altere[0] ^= 0xff
      expect(() =>
        dechiffrer([iv, tag, altere.toString('base64url')].join('.')),
      ).toThrow()
    })

    it('refuse une valeur malformee', () => {
      expect(() => dechiffrer('pas-du-tout-le-bon-format')).toThrow('malformee')
    })

    it('refuse de dechiffrer avec une autre clef maitresse', () => {
      const stocke = chiffrer('sk-ant-api03-exemple')
      process.env.BYOK_ENCRYPTION_KEY = randomBytes(32).toString('base64')
      expect(() => dechiffrer(stocke)).toThrow()
    })
  })

  describe('clef maitresse', () => {
    it('refuse d’operer sans clef plutot que de stocker en clair', () => {
      delete process.env.BYOK_ENCRYPTION_KEY
      expect(() => chiffrer('sk-ant')).toThrow('BYOK_ENCRYPTION_KEY')
    })

    it('refuse une clef de mauvaise taille', () => {
      // Une clef trop courte serait acceptee par personne et rejetee par
      // tout le monde au pire moment. Autant le dire a la premiere ecriture.
      process.env.BYOK_ENCRYPTION_KEY = Buffer.from('trop court').toString('base64')
      expect(() => chiffrer('sk-ant')).toThrow('32 octets')
    })
  })

  it('n’expose que les quatre derniers caracteres', () => {
    expect(quatreDerniers('sk-ant-api03-abcdefgh')).toBe('efgh')
  })

  it('ne reconnait que les fournisseurs prevus', () => {
    expect(estFournisseurByok('Anthropic')).toBe(true)
    expect(estFournisseurByok('OpenRouter')).toBe(true)
    expect(estFournisseurByok('anthropic')).toBe(false)
    expect(estFournisseurByok('n’importe quoi')).toBe(false)
  })
})
