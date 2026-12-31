import { describe, expect, it } from 'vitest'
import { AGENT_MESURE, getFailoverCandidates, getModelsForPlan, hasImageContent, MODELS, ordonnerPourAgent, prefererAgentsMesures } from './models'
import { vautUnAutreEssai } from './repli'

/*
 * 18 decembre 2026 : sur le banc Nexora_site, 4 taches sur 5 s'arretaient
 * sur un 404 de Llama Scout. L'agent avait lu `globals.css`, qui contient une
 * icone SVG en `data:image/...` : le serveur y voyait une image, ecartait
 * DeepSeek, et Llama Scout n'avait aucun hebergeur acceptant les outils.
 */
const VRAIE_IMAGE = 'data:image/png;base64,' + 'iVBORw0KGgo'.repeat(40)

describe('detection des images', () => {
  it("ne prend pas un fichier de code pour une image", () => {
    const css = "background: url(\"data:image/svg+xml,%3Csvg viewBox='0 0 24 24'%3E\")"
    expect(hasImageContent([{ role: 'tool', content: css }])).toBe(false)
    expect(hasImageContent([{ role: 'user', content: css }])).toBe(false)
    expect(hasImageContent([{ role: 'user', content: "expect(url).toBe('data:image/png;base64,abc')" }])).toBe(false)
  })

  it("ignore une vraie image lue dans un resultat d'outil ou une reponse", () => {
    expect(hasImageContent([{ role: 'tool', content: VRAIE_IMAGE }])).toBe(false)
    expect(hasImageContent([{ role: 'assistant', content: VRAIE_IMAGE }])).toBe(false)
  })

  it("reconnait toujours une image envoyee par l'utilisateur", () => {
    expect(hasImageContent([{ role: 'user', content: VRAIE_IMAGE }])).toBe(true)
    expect(hasImageContent([{ role: 'user', content: [{ type: 'text', text: VRAIE_IMAGE }] }])).toBe(true)
    expect(
      hasImageContent([{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,abc' } }] }]),
    ).toBe(true)
  })

  it("garde DeepSeek en tete quand l'agent a lu un CSS avec une icone", () => {
    const messages = [
      { role: 'user', content: 'Corrige le style du bouton' },
      { role: 'tool', content: ".icone { background: url(\"data:image/svg+xml,%3Csvg%3E\") }" },
    ]
    const { candidates } = getFailoverCandidates('free', 'deepseek-chat', messages as any)
    expect(candidates[0].id).toBe('deepseek-chat')
  })
})

describe('repli quand OpenRouter n a aucun hebergeur', () => {
  it('passe au modele suivant sur « No endpoints found »', () => {
    const texte = '{"error":{"message":"No endpoints found for meta-llama/llama-4-scout. Every candidate endpoint was removed during routing"}}'
    expect(vautUnAutreEssai(404, texte)).toBe(true)
  })
  it("passe aussi au suivant quand le fournisseur a retire le modele", () => {
    expect(vautUnAutreEssai(404, 'Not Found')).toBe(true)
  })
})

describe('repartition du 18 decembre 2026', () => {
  it('donne 5 modeles au gratuit, sans Gemini Flash ni GPT-OSS', () => {
    expect([...getModelsForPlan('free')].sort()).toEqual(
      ['claude-haiku', 'deepseek-chat', 'glm', 'glm-flash', 'minimax-flash'],
    )
  })
  it('met Gemini Flash, GPT-OSS et Codestral a partir de Starter', () => {
    for (const plan of ['starter', 'pro', 'business', 'enterprise'] as const) {
      const m = getModelsForPlan(plan)
      for (const id of ['gemini-flash', 'gpt-oss', 'codestral', 'glm', 'minimax-flash'] as const) {
        expect(m, `${plan} ${id}`).toContain(id)
      }
    }
    expect(getModelsForPlan('starter')).not.toContain('claude-sonnet')
  })
  it('ne sert plus les modeles retires', () => {
    for (const id of ['qwen-flash', 'qwen-coder', 'llama-scout']) {
      expect((MODELS as Record<string, unknown>)[id]).toBeUndefined()
    }
  })
  it("classe les agents dans l'ordre du banc : DeepSeek, GLM 5.3, MiniMax", () => {
    const tous = ['minimax-flash', 'glm', 'deepseek-chat'].map((id) => MODELS[id as keyof typeof MODELS])
    expect(prefererAgentsMesures(tous, 3).map((m) => m.id)).toEqual([...AGENT_MESURE])
  })
  it('reste sous le plafond de 0,600 $ par million de credits', () => {
    for (const id of ['glm', 'minimax-flash'] as const) {
      const m = MODELS[id]
      const parMtok = ((m.inputCostPer1K + m.outputCostPer1K) / 2) * 1000
      expect(parMtok / m.creditMultiplier, id).toBeLessThan(0.6)
    }
  })
})

describe('fenetre de DeepSeek', () => {
  it("annonce plus de 64 000 jetons, pour ne pas resumer la conversation trop tot", () => {
    expect(MODELS['deepseek-chat'].contextWindow).toBeGreaterThanOrEqual(128_000)
  })
})

describe('ordonnerPourAgent', () => {
  it('Claude Sonnet choisi puis coupe : les agents mesures prennent le relais, pas GLM Flash', () => {
    const { candidates, complexity } = getFailoverCandidates('pro', 'claude-sonnet', [{ role: 'user', content: 'crée le composant' }] as any)
    const ids = ordonnerPourAgent(candidates, complexity, 'explicite').map((m) => m.id)
    expect(ids[0]).toBe('claude-sonnet')
    expect(ids.slice(1, 4)).toEqual(['deepseek-chat', 'glm', 'minimax-flash'])
    expect(ids.indexOf('glm-flash')).toBeGreaterThan(3)
    expect([...ids].sort()).toEqual(candidates.map((m) => m.id).sort())
  })
  it('en Auto, ne change pas de comportement', () => {
    const { candidates, complexity } = getFailoverCandidates('free', undefined, [{ role: 'user', content: 'x' }] as any)
    expect(ordonnerPourAgent(candidates, complexity, 'auto')[0].id).toBe('deepseek-chat')
  })
})
