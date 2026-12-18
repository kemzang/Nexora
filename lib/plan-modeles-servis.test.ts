import { describe, expect, it } from 'vitest'
import { getModelsForPlan, MODELS, PLANS, type ModelId, type PlanId } from './models'

/**
 * Un plan ne propose que ce qu'il sert.
 *
 * L'intention d'origine etait « liste ouverte, restriction a l'usage » :
 * montrer tout le catalogue, et laisser le serveur basculer vers un modele
 * autorise. En pratique, ca donnait le pire des deux mondes.
 *
 * Le 6 decembre 2026, Bryan — sur starter — a demande pourquoi son journal
 * mentionnait `claude-sonnet`. Il etait en DEUXIEME position de l'ordre du
 * plan starter, alors que ce plan ne l'inclut pas. Le selecteur le
 * proposait donc en tete ; le serveur servait silencieusement autre chose.
 * L'utilisateur croyait travailler sur Sonnet en etant sur Haiku.
 *
 * Le serveur faisait bien son travail — aucune fuite, aucun surcout. C'est
 * l'AFFICHAGE qui mentait.
 */

const PLAN_IDS: PlanId[] = ['free', 'starter', 'pro', 'business', 'enterprise']

/** L'ordre d'affichage declare dans la route, relu depuis la source. */
function ordreDeLaRoute(): Record<string, string[]> {
  const { readFileSync } = require('node:fs') as typeof import('node:fs')
  const { join } = require('node:path') as typeof import('node:path')
  const src = readFileSync(
    join(__dirname, '..', 'app/api/proxy/ide/list-assistants/route.ts'),
    'utf8',
  )
  const bloc = src.match(/const ORDRE: Record<string, ModelId\[\]> = \{([\s\S]*?)\n  \}/)
  if (!bloc) throw new Error('ORDRE introuvable')
  const res: Record<string, string[]> = {}
  for (const m of bloc[1].matchAll(/(\w+): \[([^\]]*)\]/g)) {
    res[m[1]] = [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])
  }
  return res
}

describe('modeles proposes par plan', () => {
  const ORDRE = ordreDeLaRoute()

  it('aucun ordre ne cite un modele hors de son plan', () => {
    // C'est la faute d'origine : `claude-sonnet` en 2e position du plan
    // starter, qui ne l'inclut pas.
    const fautes: string[] = []
    for (const plan of PLAN_IDS) {
      const autorises = new Set(getModelsForPlan(plan))
      for (const id of ORDRE[plan] ?? []) {
        if (!autorises.has(id as ModelId)) fautes.push(`${plan} propose ${id}`)
      }
    }
    expect(fautes).toEqual([])
  })

  it('chaque plan propose au moins un modele', () => {
    // Filtrer sans garde pourrait vider la liste et laisser l'utilisateur
    // sans aucun modele — une panne pire que l'affichage trompeur.
    for (const plan of PLAN_IDS) {
      expect(getModelsForPlan(plan).length, `plan ${plan}`).toBeGreaterThan(0)
    }
  })

  it('tout modele d_un plan existe dans le catalogue', () => {
    const fautes: string[] = []
    for (const plan of PLAN_IDS) {
      for (const id of getModelsForPlan(plan)) {
        if (!MODELS[id]) fautes.push(`${plan} -> ${id}`)
      }
    }
    expect(fautes).toEqual([])
  })

  it('un plan superieur n_offre jamais moins qu_un plan inferieur', () => {
    // Un palier payant qui retire un modele au palier precedent serait une
    // regression visible par l_utilisateur le jour de son upgrade.
    const ordre: PlanId[] = ['free', 'starter', 'pro', 'business']
    for (let i = 1; i < ordre.length; i++) {
      const bas = new Set(getModelsForPlan(ordre[i - 1]))
      const haut = new Set(getModelsForPlan(ordre[i]))
      const perdus = [...bas].filter((m) => !haut.has(m))
      expect(perdus, `${ordre[i]} perd des modeles de ${ordre[i - 1]}`).toEqual([])
    }
  })

  it('starter ne sert pas exactement le meme catalogue que free', () => {
    // Jusqu'au 6 decembre 2026 les deux listes etaient identiques, aux six
    // memes modeles. Starter a 5 $ n'achetait donc que du quota : un prospect
    // qui comparait les deux pages ne voyait aucune difference de capacite.
    // Cette assertion existe pour qu'un futur allegement de la liste ne les
    // refasse pas coincider sans que personne ne s'en apercoive.
    const free = new Set(getModelsForPlan('free'))
    const starter = getModelsForPlan('starter')
    const enPlus = starter.filter((m) => !free.has(m))
    expect(enPlus.length, 'starter n_ajoute rien a free').toBeGreaterThan(0)
  })

  it('un modele ajoute a starter ne coute pas plus cher que ceux deja servis', () => {
    // La raison pour laquelle ces trois-la pouvaient descendre dans starter
    // sans toucher la marge : ils sortent moins cher par jeton que le plus
    // cher que ce plan servait deja. Si quelqu'un ajoute demain un modele a
    // x11 au meme endroit, 4M credits ne financeront plus le mois et le test
    // le dira avant le client.
    // Gemini Flash compte parmi « ceux deja servis » : il etait dans free et
    // starter avant la repartition du 18 decembre 2026, qui l'a seulement
    // retire de free. Il reste la reference du plus cher de starter.
    const free = new Set(getModelsForPlan('free'))
    const dejaLa = getModelsForPlan('starter').filter((m) => free.has(m) || m === 'gemini-flash')
    const plafond = Math.max(...dejaLa.map((m) => MODELS[m].outputCostPer1K))
    const plafondMulti = Math.max(...dejaLa.map((m) => MODELS[m].creditMultiplier))

    for (const id of getModelsForPlan('starter')) {
      if (free.has(id)) continue
      expect(MODELS[id].outputCostPer1K, `${id} sort plus cher que le plan`).toBeLessThanOrEqual(
        plafond,
      )
      expect(MODELS[id].creditMultiplier, `${id} consomme plus vite que le plan`).toBeLessThanOrEqual(
        plafondMulti,
      )
    }
  })

  it('les modeles chers restent la raison de passer a Pro', () => {
    // Sonnet (x11), Gemini Pro (x12) et Opus (x22) : a 4M credits un seul tour
    // d'agent en coute ~440 000, soit neuf tours pour le mois entier. Les
    // descendre dans starter promettrait ce que le plafond ne peut pas payer.
    const starter = new Set(getModelsForPlan('starter'))
    for (const id of ['claude-sonnet', 'claude-opus', 'gemini-pro'] as ModelId[]) {
      expect(starter.has(id), `${id} ne doit pas etre dans starter`).toBe(false)
      expect(new Set(getModelsForPlan('pro')).has(id), `${id} doit rester dans pro`).toBe(true)
    }
  })

  it('PLANS et getModelsForPlan disent la meme chose', () => {
    for (const plan of PLAN_IDS) {
      const declare = (PLANS as any)[plan]?.models
      if (!declare) continue
      expect(getModelsForPlan(plan).sort()).toEqual([...declare].sort())
    }
  })
})
