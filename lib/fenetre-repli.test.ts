import { describe, expect, it } from 'vitest'
import { garderCeuxQuiTiennent } from './fenetre-repli'

const claude = { id: 'claude', contextWindow: 1_000_000 }
const deepseek = { id: 'deepseek', contextWindow: 64_000 }
const gemini = { id: 'gemini', contextWindow: 1_000_000 }

describe('garderCeuxQuiTiennent', () => {
  it('ecarte du repli un modele trop petit pour la conversation', () => {
    // 150 000 jetons : Claude et Gemini, oui ; DeepSeek, non.
    const r = garderCeuxQuiTiennent([claude, deepseek, gemini], 600_000, 8_000)
    expect(r.map((c) => c.id)).toEqual(['claude', 'gemini'])
  })

  it("garde l'ordre et tout le monde quand la conversation est courte", () => {
    const r = garderCeuxQuiTiennent([claude, deepseek, gemini], 20_000, 8_000)
    expect(r.map((c) => c.id)).toEqual(['claude', 'deepseek', 'gemini'])
  })

  it('reserve la place de la reponse', () => {
    // 60 000 jetons d'entree + 8 000 de reponse depassent 64 000.
    expect(garderCeuxQuiTiennent([deepseek, claude], 240_000, 8_000).map((c) => c.id)).toEqual([
      'claude',
    ])
  })

  it('ne vide jamais la liste', () => {
    const r = garderCeuxQuiTiennent([deepseek], 10_000_000, 8_000)
    expect(r).toEqual([deepseek])
  })
})
