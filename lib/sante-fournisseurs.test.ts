/**
 * Le disjoncteur doit ecarter sans nuire.
 *
 * Deux dangers symetriques : ne rien ecarter (et faire attendre l'utilisateur
 * sur un fournisseur en panne), ou ecarter trop (et couper le service, ou le
 * faire payer plus cher). Les cas limites ci-dessous sont ceux qui comptent.
 */
import { describe, expect, it } from 'vitest'
import { ecarterMalades } from './sante-fournisseurs'

type M = { id: string; provider: string; creditMultiplier: number }
const m = (id: string, provider: string, mult: number): M => ({
  id,
  provider,
  creditMultiplier: mult,
})

const ecarter = (c: M[], malades: string[], peutDegagerLaTete = true) =>
  ecarterMalades(
    c,
    new Set(malades),
    (x) => x.provider,
    (x) => x.creditMultiplier,
    peutDegagerLaTete,
  ).map((x) => x.id)

describe('ecarterMalades', () => {
  it('repousse le modele du fournisseur malade derriere les sains', () => {
    const c = [m('a', 'DeepSeek', 1), m('b', 'Google', 1), m('c', 'Google', 2)]
    expect(ecarter(c, ['deepseek'])).toEqual(['b', 'c', 'a'])
  })

  it('ne retire jamais personne : le malade reste essayable', () => {
    const c = [m('a', 'DeepSeek', 1), m('b', 'Google', 1)]
    expect(ecarter(c, ['deepseek'])).toHaveLength(2)
  })

  it('ne coupe pas le service quand TOUS sont marques malades', () => {
    // Une panne reseau de notre cote les marquerait tous. Un disjoncteur qui
    // coupe tout est une panne qu'on s'inflige.
    const c = [m('a', 'DeepSeek', 1), m('b', 'Google', 4)]
    expect(ecarter(c, ['deepseek', 'google'])).toEqual(['a', 'b'])
  })

  it("ne degage pas la tete pour un remplacant plus cher", () => {
    // DeepSeek tousse, mais le seul sain coute quatre fois plus. On prefere
    // attendre : personne n'a demande a payer davantage.
    const c = [m('deepseek', 'DeepSeek', 1), m('gemini', 'Google', 4)]
    expect(ecarter(c, ['deepseek'])).toEqual(['deepseek', 'gemini'])
  })

  it('degage la tete pour un remplacant au meme prix', () => {
    const c = [m('deepseek', 'DeepSeek', 1), m('glm', 'OpenRouter', 1)]
    expect(ecarter(c, ['deepseek'])).toEqual(['glm', 'deepseek'])
  })

  it('degage la tete pour un remplacant moins cher', () => {
    const c = [m('cher', 'Anthropic', 8), m('moins', 'DeepSeek', 1)]
    expect(ecarter(c, ['anthropic'])).toEqual(['moins', 'cher'])
  })

  it("n'est pas sensible a la casse du nom de fournisseur", () => {
    // `MODELS` ecrit « DeepSeek », le cache travaille en minuscules.
    const c = [m('a', 'DeepSeek', 1), m('b', 'Google', 1)]
    expect(ecarter(c, ['DEEPSEEK'])).toEqual(['b', 'a'])
  })

  it('ne touche a rien sans fournisseur malade', () => {
    const c = [m('a', 'DeepSeek', 1), m('b', 'Google', 4)]
    expect(ecarter(c, [])).toEqual(['a', 'b'])
  })

  it('laisse une liste a un seul candidat intacte', () => {
    const c = [m('a', 'DeepSeek', 1)]
    expect(ecarter(c, ['deepseek'])).toEqual(['a'])
  })

  it('conserve l ordre relatif des sains entre eux', () => {
    // L'ordre d'origine porte le tri par capacite puis par cout : le
    // disjoncteur ne doit pas le defaire.
    const c = [
      m('mal', 'DeepSeek', 1),
      m('s1', 'Google', 1),
      m('s2', 'Google', 2),
      m('s3', 'OpenRouter', 3),
    ]
    expect(ecarter(c, ['deepseek'])).toEqual(['s1', 's2', 's3', 'mal'])
  })

  describe('quand l utilisateur a nomme son modele', () => {
    // Il a choisi. On ne lui repond pas avec un autre modele parce qu'un
    // fournisseur tousse — meme moins cher, meme plus rapide. Ce qu'on
    // peut faire, c'est ne pas gaspiller les tentatives SUIVANTES.
    it('la tete ne bouge pas, meme si son fournisseur est malade', () => {
      const c = [m('opus', 'Anthropic', 22), m('deepseek', 'DeepSeek', 1)]
      expect(ecarter(c, ['anthropic'], false)).toEqual(['opus', 'deepseek'])
    })

    it('mais la suite est quand meme reordonnee', () => {
      // Tentatives 2 et 3 : la, aucun choix de l'utilisateur n'est en jeu,
      // et sauter un fournisseur en panne lui epargne une attente.
      const c = [
        m('opus', 'Anthropic', 22),
        m('mal', 'DeepSeek', 1),
        m('sain', 'Google', 4),
      ]
      expect(ecarter(c, ['deepseek'], false)).toEqual(['opus', 'sain', 'mal'])
    })

    it('une tete saine reste en tete, evidemment', () => {
      const c = [m('opus', 'Anthropic', 22), m('mal', 'DeepSeek', 1)]
      expect(ecarter(c, ['deepseek'], false)).toEqual(['opus', 'mal'])
    })
  })
})
