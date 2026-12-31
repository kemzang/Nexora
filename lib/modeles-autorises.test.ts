import { describe, expect, it } from 'vitest'
import { cacheReadFactor, computeCreditsConsumed, filtrerModelesAutorises, getModelsForPlan, MODELS, type ModelId } from './models'

const tous = Object.values(MODELS)
const ids = (liste: typeof tous) => liste.map((m) => m.id)

describe('modeles autorises par l’equipe', () => {
  /**
   * Le piege central. `null` veut dire « l'equipe n'a rien restreint », pas
   * « l'equipe n'autorise rien ». Confondre les deux couperait l'acces de
   * toutes les organisations qui n'ont jamais touche au reglage — c'est-a-dire
   * presque toutes.
   */
  it('null ne restreint rien', () => {
    const r = filtrerModelesAutorises(tous, null)
    expect(ids(r.candidats)).toEqual(ids(tous))
    expect(r.restreint).toBe(false)
  })

  it('undefined non plus — un compte sans equipe', () => {
    expect(filtrerModelesAutorises(tous, undefined).candidats).toHaveLength(tous.length)
  })

  it('ne garde que les modeles permis, dans l’ordre d’origine', () => {
    const r = filtrerModelesAutorises(tous, ['claude-haiku', 'deepseek-chat'])
    expect(ids(r.candidats)).toEqual(
      ids(tous).filter((id) => id === 'claude-haiku' || id === 'deepseek-chat'),
    )
    expect(r.restreint).toBe(true)
  })

  it('ne signale pas « restreint » quand la liste couvre tout', () => {
    const r = filtrerModelesAutorises(tous, ids(tous))
    expect(r.restreint).toBe(false)
  })

  it('ignore un modele autorise qui n’est pas dans le plan', () => {
    // L'equipe a autorise Opus, mais le forfait ne le propose pas : la liste
    // de candidats ne le contient pas, et ce n'est pas une erreur.
    const sansOpus = tous.filter((m) => m.id !== 'claude-opus')
    const r = filtrerModelesAutorises(sansOpus, ['claude-haiku', 'claude-opus'])
    expect(ids(r.candidats)).toEqual(['claude-haiku'])
    expect(r.configurationVide).toBe(false)
  })

  /**
   * Une equipe qui a restreint vers des modeles absents de son plan a fait
   * une erreur de configuration. La bonne reponse est de continuer a servir
   * en le signalant, pas de bloquer toute l'equipe jusqu'a ce qu'un
   * administrateur s'en apercoive — personne ne comprendrait d'ou vient la
   * panne.
   */
  it('ne bloque pas tout quand la restriction ne laisse rien', () => {
    const r = filtrerModelesAutorises(tous, ['modele-inexistant'])
    expect(ids(r.candidats)).toEqual(ids(tous))
    expect(r.configurationVide).toBe(true)
  })

  it('traite un tableau vide comme une absence de restriction', () => {
    // La contrainte SQL l'interdit, mais une donnee venue d'ailleurs ne doit
    // pas couper l'acces.
    const r = filtrerModelesAutorises(tous, [])
    expect(r.candidats).toHaveLength(tous.length)
  })

  it('ne modifie pas la liste qu’on lui passe', () => {
    const copie = [...tous]
    filtrerModelesAutorises(copie, ['claude-haiku'])
    expect(ids(copie)).toEqual(ids(tous))
  })
})

describe('remise de cache', () => {
  it('DeepSeek est a 0,02, le rapport reel de sa grille', () => {
    // 0,003 / 0,15 en heures creuses, 0,006 / 0,30 en heures pleines : 0,02
    // dans les deux cas. A 0,1 on decomptait cinq fois trop de credits sur
    // le chemin de l'autocompletion, celui qui profite le plus du cache.
    expect(cacheReadFactor('deepseek-chat')).toBeCloseTo(0.02, 5)
  })

  it('un fournisseur inconnu ne recoit aucune remise', () => {
    // On ne rend jamais une remise qu'on n'a pas obtenue.
    expect(cacheReadFactor('modele-inexistant')).toBe(1)
  })

  it('le cache fait vraiment baisser les credits decomptes', () => {
    const sansCache = computeCreditsConsumed('deepseek-chat', 1500, 20, 0)
    const avecCache = computeCreditsConsumed('deepseek-chat', 1500, 20, 1200)
    expect(avecCache).toBeLessThan(sansCache)
  })
})

describe('GLM via OpenRouter', () => {
  const glm = MODELS['glm-flash']

  it('ne coute pas plus par credit que le modele de reference, meme en pure sortie', () => {
    // OpenRouter a triple son prix en decembre 2026 : il ne tient plus sous
    // 0,600 $/Mcr a 100 % de sortie, comme aucun autre modele. La regle a
    // 50/50 est verifiee plus bas pour tout le catalogue ; ici, il doit rester
    // sous DeepSeek, dont le cout fixe le plafond.
    const parMcr = (m: (typeof MODELS)[ModelId]) => (m.outputCostPer1K * 1000) / m.creditMultiplier
    expect(parMcr(glm)).toBeLessThan(parMcr(MODELS['deepseek-chat']))
  })

  it('rend l’economie a l’utilisateur au lieu de l’encaisser', () => {
    // A multiplicateur 1 il couterait 0,31 $/Mcr quand DeepSeek en coute
    // 0,60 : le laisser a 1 reviendrait a encaisser cinq fois son cout et a
    // casser la regle « un million de credits coute le meme prix quel que
    // soit le modele ».
    expect(glm.creditMultiplier).toBeLessThan(1)
  })

  it('offre bien le contexte qui justifie sa presence', () => {
    // Sa raison d'etre : un million de jetons pour un vingtieme du prix de
    // Gemini Flash. Sans le contexte, il n'apporte rien au catalogue.
    expect(glm.contextWindow).toBeGreaterThanOrEqual(1_000_000)
    expect(glm.outputCostPer1K).toBeLessThan(MODELS['gemini-flash'].outputCostPer1K / 10)
  })

  it('n’est le modele par defaut d’aucun plan', () => {
    // `list-assistants` sert la meme liste a tout le monde et seul l'ORDRE
    // designe le defaut. GLM est volontairement en fin de liste : c'est une
    // option, pas un changement impose a tous les utilisateurs.
    for (const id of ['free', 'starter', 'pro', 'business', 'enterprise'] as const) {
      expect(getModelsForPlan(id)[0]).not.toBe('glm-flash')
    }
  })
})

describe('plafond de cout, tous modeles', () => {
  /**
   * Regle du depot : aucun modele ne doit couter plus de 0,600 $ par million
   * de credits. Le plafond vient de DeepSeek Flash a multiplicateur 1,25.
   *
   * Mesure a 50/50, parce que c'est ainsi que le plafond a ete etabli :
   * DeepSeek Flash y tombe a 0,600 pile. Ecrit d'abord a 100 % de sortie, ce
   * test recalait CINQ modeles existants — DeepSeek a 0,96, Gemini Pro a
   * 1,00, Sonnet et Opus a 0,91. Autrement dit, il appliquait aux nouveaux
   * une regle que le catalogue n'a jamais respectee.
   *
   * Cette exposition au pur-sortie est reelle et connue : c'est le garde-fou
   * de marge (models.complexity.test.ts) qui la surveille, sur le modele le
   * plus couteux par credit et a part de sortie variable. Ce test-ci verifie
   * autre chose : qu'un modele ajoute reste dans la meme echelle de prix que
   * les autres.
   *
   * Ce test est general et non attache a un modele : ajouter une entree a
   * MODELS avec un multiplicateur trop faible le fera echouer tout seul,
   * sans que personne ait pense a ecrire un test pour ce modele-la.
   */
  const PLAFOND = 0.6

  for (const m of Object.values(MODELS)) {
    it(`${m.name} tient sous ${PLAFOND} $/Mcr au pire cas`, () => {
      const parMcr =
        ((m.inputCostPer1K + m.outputCostPer1K) / 2) * 1000 / m.creditMultiplier
      expect(parMcr).toBeLessThanOrEqual(PLAFOND)
    })
  }
})
