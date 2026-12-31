import { describe, expect, it } from 'vitest'
import {
  EN_ESSAI,
  MODELS,
  PLANS,
  computeCreditsConsumed,
  facteurLong,
  getFailoverCandidates,
  modelesServis,
  selectBestModel,
  type ModelId,
  type PlanId,
} from './models'
import { reglagesGemini } from './flux-fournisseurs'
import { buildAnthropicBody } from './anthropicMessages'

const demande = [{ role: 'user', content: 'Refactor the payment architecture' }]
const essais = [...new Set(Object.values(EN_ESSAI).flatMap((l) => [...(l ?? [])]))]
const PLAFOND = 0.6

describe('tarif des longues demandes (Haiku)', () => {
  it('bascule juste apres 100 000 jetons, pas a 100 000', () => {
    expect(facteurLong('claude-haiku', 0)).toBe(1)
    expect(facteurLong('claude-haiku', 100_000)).toBe(1)
    expect(facteurLong('claude-haiku', 100_001)).toBe(5)
    expect(computeCreditsConsumed('claude-haiku', 100_000, 0)).toBe(100_000)
    expect(computeCreditsConsumed('claude-haiku', 100_001, 0)).toBe(500_005)
  })

  it('juge sur la taille totale, cache compris', () => {
    // 120 000 jetons dont 119 000 relus : (1 000 + 11 900) x 5
    expect(computeCreditsConsumed('claude-haiku', 120_000, 0, 119_000)).toBe(64_500)
  })

  it('ne vend jamais au-dessus du plafond, courte ou longue demande', () => {
    for (const m of Object.values(MODELS)) {
      for (const n of [1_000, 100_000, 100_001, 900_000]) {
        const f = facteurLong(m.id, n)
        const cout = (n * m.inputCostPer1K * f) / 1000 + (n * m.outputCostPer1K * f) / 1000
        expect((cout / computeCreditsConsumed(m.id, n, n)) * 1e6, `${m.id} ${n}`).toBeLessThanOrEqual(PLAFOND + 1e-9)
      }
    }
  })

  it('ne touche pas les autres modeles, ni un modele inconnu', () => {
    expect(facteurLong('deepseek-chat', 900_000)).toBe(1)
    expect(facteurLong('inconnu', 900_000)).toBe(1)
  })
})

describe('modeles a l_essai', () => {
  it('ne sont proposes a personne', () => {
    const vus = new Set(modelesServis().map((m) => m.id))
    for (const id of essais) {
      expect(vus.has(id), id).toBe(false)
      for (const p of Object.values(PLANS)) expect(p.models).not.toContain(id)
    }
  })

  it('repondent si on les nomme, sur les forfaits prevus seulement', () => {
    for (const plan of Object.keys(PLANS) as PlanId[]) {
      for (const id of essais as ModelId[]) {
        const servi = selectBestModel(plan, id, demande).model.id === id
        expect(servi, `${plan} ${id}`).toBe(EN_ESSAI[plan]?.includes(id) ?? false)
      }
    }
  })

  it('ne sont choisis ni par Auto ni par le repli', () => {
    for (const plan of Object.keys(PLANS) as PlanId[]) {
      const ids = getFailoverCandidates(plan, undefined, demande).candidates.map((m) => m.id)
      expect(ids.filter((id) => essais.includes(id)), plan).toEqual([])
    }
  })

  it('DISABLED_MODELS les coupe aussi', () => {
    const avant = process.env.DISABLED_MODELS
    process.env.DISABLED_MODELS = 'gemini-carbon'
    try {
      expect(selectBestModel('business', 'gemini-carbon', demande).model.id).not.toBe('gemini-carbon')
    } finally {
      if (avant === undefined) delete process.env.DISABLED_MODELS
      else process.env.DISABLED_MODELS = avant
    }
  })
})

describe('ce que les nouveaux modeles acceptent', () => {
  it('Gemini 4 recoit un niveau, jamais un budget ni une temperature', () => {
    for (const id of ['gemini-hydrogen', 'gemini-neon', 'gemini-carbon'] as ModelId[]) {
      expect(reglagesGemini(MODELS[id].apiIdentifier, 65536, 0.2)).toEqual({ thinkingConfig: { thinkingLevel: 'medium' } })
    }
  })

  it('Gemini 3 garde son budget et sa temperature, zero compris', () => {
    expect(reglagesGemini('gemini-3.8-flash', 4096, 0)).toEqual({ temperature: 0, thinkingConfig: { thinkingBudget: 1024 } })
    expect(reglagesGemini('gemini-3.8-flash', 4096)).toMatchObject({ temperature: 0.7 })
  })

  it('un outil impose est laisse au choix, sauf pour Haiku', () => {
    const corps = (tool_choice: unknown, modele: string) =>
      buildAnthropicBody({ messages: demande, tool_choice }, modele).tool_choice
    const nomme = { type: 'function', function: { name: 'lire' } }
    for (const m of ['claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5']) {
      expect(corps('required', m)).toEqual({ type: 'auto' })
      expect(corps(nomme, m)).toEqual({ type: 'auto' })
      expect(corps('none', m)).toEqual({ type: 'none' })
      expect(corps('auto', m)).toEqual({ type: 'auto' })
    }
    expect(corps('required', 'claude-haiku-5-5')).toEqual({ type: 'any' })
    expect(corps(nomme, 'claude-haiku-5-5')).toEqual({ type: 'tool', name: 'lire' })
  })
})
