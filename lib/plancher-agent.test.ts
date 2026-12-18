/**
 * Un tour d'agent part sur un modèle qui AGIT.
 *
 * La présence de `tools` dans la requête signe le mode agent. Les modèles
 * de capacité 2 y répondent mal : au lieu d'appeler l'outil, ils décrivent
 * ce qu'ils feraient — « Je restaure la page complète avec les 8 cartes : »
 * — puis s'arrêtent. L'utilisateur voit un agent qui annonce et ne fait
 * rien. Observé le 5 décembre 2026.
 *
 * Le plancher ne s'applique qu'en mode Auto : si l'utilisateur a nommé son
 * modèle, c'est le sien qui part, règle posée le 1er décembre.
 */
import { describe, expect, it } from 'vitest'
import { MODELS, getModelsForPlan, type ModelId } from './models'

/** Reproduit le filtre de la route, sur les mêmes données. */
function candidatsPourAgent(
  candidats: ModelId[],
  avecOutils: boolean,
  choix: 'auto' | 'explicite',
) {
  const liste = candidats.map((id) => MODELS[id])
  if (!avecOutils || choix !== 'auto') return liste
  const capables = liste.filter((m) => m.capability >= 3)
  return capables.length > 0 ? capables : liste
}

describe('plancher de capacité en mode agent', () => {
  const pro = getModelsForPlan('pro')

  it('écarte les modèles de capacité 2 quand des outils sont fournis', () => {
    const retenus = candidatsPourAgent(pro, true, 'auto')
    expect(retenus.length).toBeGreaterThan(0)
    expect(retenus.every((m) => m.capability >= 3)).toBe(true)
  })

  it('laisse tout passer hors mode agent', () => {
    const retenus = candidatsPourAgent(pro, false, 'auto')
    expect(retenus.some((m) => m.capability < 3)).toBe(true)
  })

  it("respecte un modèle nommé par l'utilisateur, même faible", () => {
    // Règle du 1er décembre : un choix explicite ne se remplace pas.
    const retenus = candidatsPourAgent(['glm-flash', 'claude-sonnet'], true, 'explicite')
    expect(retenus[0].id).toBe('glm-flash')
  })

  it('ne vide jamais la liste', () => {
    // Si aucun candidat n'atteint 3, mieux vaut un modèle faible qu'un
    // refus de répondre.
    const faibles: ModelId[] = ['glm-flash', 'gemini-flash']
    expect(candidatsPourAgent(faibles, true, 'auto')).toHaveLength(2)
  })

  it('le plan gratuit garde de quoi travailler en agent', () => {
    const retenus = candidatsPourAgent(getModelsForPlan('free'), true, 'auto')
    expect(retenus.length).toBeGreaterThan(0)
    expect(retenus.every((m) => m.capability >= 3)).toBe(true)
  })
})
