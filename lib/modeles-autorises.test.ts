import { describe, expect, it } from 'vitest'
import { filtrerModelesAutorises, MODELS } from './models'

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
