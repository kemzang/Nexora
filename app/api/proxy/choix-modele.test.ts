/**
 * Le modele nomme par l'utilisateur est celui qu'on appelle.
 *
 * L'extension envoie un modele concret dans TOUS les cas : en mode Auto,
 * elle en designe un elle-meme avant d'appeler. Le serveur ne pouvait donc
 * pas distinguer « je veux Opus » de « choisis pour moi », avec deux
 * consequences opposees et toutes deux mauvaises :
 *
 *   - en choix explicite, nos reordonnancements pouvaient servir un autre
 *     modele que celui demande, sans le dire ;
 *   - en mode Auto, notre routage ne s'executait JAMAIS, alors qu'il en
 *     sait plus que l'extension : sante des fournisseurs, solde restant,
 *     politique d'equipe, et les modeles bon marche qu'elle ne connait pas.
 *
 * L'en-tete `X-Nexora-Model-Choice` tranche. Ce test verrouille le defaut
 * et le cablage, parce que c'est une regle produit et pas un detail.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const ROUTE = 'app/api/proxy/model-proxy/v1/chat/completions/route.ts'

describe('en-tete de choix de modele', () => {
  it("l'absence d'en-tete vaut « explicite »", () => {
    // Une extension ancienne n'envoie rien. Lui substituer un modele serait
    // un changement de comportement silencieux sur les postes deja
    // installes — donc le defaut sur est d'honorer ce qui est demande.
    const s = readFileSync(ROUTE, 'utf8')
    expect(s).toContain("x-nexora-model-choice")
    expect(s).toMatch(/=== 'auto'\s*\n?\s*\?\s*'auto'\s*\n?\s*:\s*'explicite'/)
  })

  it('le modele demande est ignore UNIQUEMENT en mode Auto', () => {
    const s = readFileSync(ROUTE, 'utf8')
    expect(s).toContain("choixModele === 'auto' ? undefined : (preferredModel as ModelId)")
  })

  it('le disjoncteur ne degage la tete qu en mode Auto', () => {
    const s = readFileSync(ROUTE, 'utf8')
    const appel = s.slice(s.indexOf('ecarterMalades('))
    expect(appel.slice(0, 400)).toContain("choixModele === 'auto'")
  })
})
