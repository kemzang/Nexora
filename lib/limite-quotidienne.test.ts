import { describe, expect, it } from 'vitest'
import {
  compterAppelQuotidien,
  jourUtc,
  messageLimiteAtteinte,
  secondesAvantMinuitUtc,
} from './limite-quotidienne'
import { PLANS } from './models'

/** Compteur en memoire, pour observer ce que la fonction demande au cache. */
function compteur() {
  const valeurs = new Map<string, number>()
  const ttls: number[] = []
  const clefs: string[] = []
  return {
    valeurs,
    ttls,
    clefs,
    inc: async (key: string, ttl: number) => {
      clefs.push(key)
      ttls.push(ttl)
      const v = (valeurs.get(key) ?? 0) + 1
      valeurs.set(key, v)
      return v
    },
  }
}

describe('limite quotidienne', () => {
  it('laisse passer sous la limite et refuse au-dela', async () => {
    const c = compteur()
    const limite = PLANS.free.maxRequestsPerDay
    let dernier
    for (let i = 0; i < limite; i++) {
      dernier = await compterAppelQuotidien('u1', 'free', c.inc)
    }
    expect(dernier?.autorise).toBe(true)
    expect(dernier?.utilise).toBe(limite)

    const suivant = await compterAppelQuotidien('u1', 'free', c.inc)
    expect(suivant.autorise).toBe(false)
    expect(suivant.utilise).toBe(limite + 1)
  })

  it('compte separement chaque utilisateur', async () => {
    const c = compteur()
    await compterAppelQuotidien('u1', 'free', c.inc)
    const autre = await compterAppelQuotidien('u2', 'free', c.inc)
    expect(autre.utilise).toBe(1)
  })

  it('compte separement chaque jour', async () => {
    const c = compteur()
    await compterAppelQuotidien('u1', 'free', c.inc, new Date('2026-11-28T10:00:00Z'))
    const demain = await compterAppelQuotidien(
      'u1',
      'free',
      c.inc,
      new Date('2026-11-29T10:00:00Z'),
    )
    expect(demain.utilise).toBe(1)
  })

  it('ne limite pas Enterprise', async () => {
    const c = compteur()
    const v = await compterAppelQuotidien('u1', 'enterprise', c.inc)
    expect(v.autorise).toBe(true)
    expect(v.limite).toBeNull()
    // Et ne consomme meme pas d'appel au cache : inutile de compter ce qu'on
    // ne limite pas.
    expect(c.clefs).toHaveLength(0)
  })

  /**
   * Le choix le plus important du module. Une panne d'Upstash qui couperait
   * l'acces de tous les clients payants serait un incident bien plus grave
   * que quelques requetes au-dela du quota pendant la panne.
   */
  it('laisse passer quand le cache ne repond pas', async () => {
    const v = await compterAppelQuotidien('u1', 'free', async () => null)
    expect(v.autorise).toBe(true)
  })

  describe('fenetre', () => {
    it('pose un TTL qui expire a minuit UTC', async () => {
      const c = compteur()
      const midi = new Date('2026-11-28T12:00:00Z')
      await compterAppelQuotidien('u1', 'free', c.inc, midi)
      expect(c.ttls[0]).toBe(12 * 3600)
    })

    it('ne pose jamais un TTL nul ou negatif', () => {
      // Une seconde avant minuit, l'arrondi pourrait donner 0 — et un TTL de
      // 0 supprimerait la clef aussitot, donc aucune limite.
      const presqueMinuit = new Date('2026-11-28T23:59:59.900Z')
      expect(secondesAvantMinuitUtc(presqueMinuit)).toBeGreaterThan(0)
    })

    it('le jour est en UTC, pas en heure locale', () => {
      expect(jourUtc(new Date('2026-11-28T23:30:00Z'))).toBe('2026-11-28')
      expect(jourUtc(new Date('2026-11-29T00:30:00Z'))).toBe('2026-11-29')
    })
  })

  it('le message dit la limite, le forfait et le delai', () => {
    const texte = messageLimiteAtteinte(
      { autorise: false, utilise: 201, limite: 200, resetDans: 7200 },
      'free',
    )
    expect(texte).toContain('200')
    expect(texte).toContain(PLANS.free.name)
    expect(texte).toMatch(/2 hours/)
  })
})
