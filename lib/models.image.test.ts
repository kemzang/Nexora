import { describe, expect, it } from 'vitest'
import { garderCeuxQuiAgissent, getFailoverCandidates, hasImageContent } from './models'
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
  it("ne relance pas un 404 ordinaire", () => {
    expect(vautUnAutreEssai(404, 'Not Found')).toBe(false)
  })
})

describe('demandes avec outils', () => {
  it("n'envoie pas un tour d'agent a Llama Scout", () => {
    const liste = [{ id: 'llama-scout' }, { id: 'deepseek-chat' }]
    expect(garderCeuxQuiAgissent(liste, true).map((c) => c.id)).toEqual(['deepseek-chat'])
    expect(garderCeuxQuiAgissent(liste, false).map((c) => c.id)).toEqual(['llama-scout', 'deepseek-chat'])
  })
  it('ne vide jamais la liste', () => {
    expect(garderCeuxQuiAgissent([{ id: 'llama-scout' }], true).map((c) => c.id)).toEqual(['llama-scout'])
  })
})
