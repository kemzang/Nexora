/**
 * Les modeles ne se recopient pas en prose.
 *
 * Chaque carte de plan affiche la liste des modeles, produite a partir du
 * tableau `models` — exacte par construction. Quand `features` repetait la
 * meme chose en toutes lettres, il y avait deux sources de verite, et la
 * seconde a derive : le plan gratuit donnait DeepSeek, Gemini Flash et
 * Claude Haiku, et n'en annoncait que deux.
 *
 * Rien ne signalait l'ecart. Ce test le signale.
 */
import { describe, expect, it } from 'vitest'
import { MODELS, PLANS, type PlanId } from './models'

const PLANS_PAYANTS: PlanId[] = [
  'free',
  'starter',
  'pro',
  'business',
  'enterprise',
]

describe('les puces de plan ne nomment aucun modele', () => {
  it('aucune entree de features ne contient un nom de modele', () => {
    const noms = Object.values(MODELS).map((m) => m.name)
    const fautifs: string[] = []

    for (const plan of PLANS_PAYANTS) {
      for (const puce of PLANS[plan].features) {
        for (const nom of noms) {
          // Le nom entier, et aussi sa marque seule — « Claude Opus 5.5 »
          // comme « Claude Opus ». Une puce qui nomme la marque et la
          // version derive aussi vite qu'une autre.
          const marque = nom.replace(/\s+[\d.]+$/, '')
          if (puce.includes(nom) || (marque.length > 6 && puce.includes(marque))) {
            fautifs.push(`${plan} : « ${puce} » nomme ${nom}`)
            break
          }
        }
      }
    }

    expect(fautifs).toEqual([])
  })

  it('chaque plan annonce bien au moins un modele, via son tableau', () => {
    // L'inverse du test precedent : avoir retire la prose ne doit pas avoir
    // laisse un plan sans aucun modele a montrer.
    for (const plan of PLANS_PAYANTS) {
      expect(PLANS[plan].models.length, plan).toBeGreaterThan(0)
      for (const id of PLANS[plan].models) {
        expect(MODELS[id], `${plan} -> ${id}`).toBeDefined()
      }
    }
  })
})
