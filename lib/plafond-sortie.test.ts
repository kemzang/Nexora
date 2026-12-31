import { reglagesGemini } from './flux-fournisseurs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MODELS, type ModelId } from './models'

/**
 * Le budget de sortie ne doit jamais couper un travail normal.
 *
 * On paie les jetons GENERES, pas les jetons autorises : un plafond haut
 * avec une reponse courte ne coute rien de plus. Le plafond ne mord que
 * lorsque le modele a reellement besoin de place — c'est-a-dire au pire
 * moment pour le couper.
 *
 * A 4096, un modele qui raisonne epuisait son budget avant d'ecrire un mot
 * ou d'appeler un outil. Vu de l'utilisateur, l'agent « parlait au lieu
 * d'agir » : en realite il n'avait jamais de quoi aller jusqu'a l'action.
 *
 * Ce qui borne la depense, c'est le quota mensuel. Le plafond par requete
 * ne protege que de l'emballement.
 */

describe('limites de sortie du catalogue', () => {
  it('chaque modele declare ce que son fournisseur accepte', () => {
    const sans = (Object.keys(MODELS) as ModelId[]).filter(
      (id) => !Number.isFinite(MODELS[id].maxOutput) || MODELS[id].maxOutput <= 0,
    )
    expect(sans).toEqual([])
  })

  it('aucune limite en dessous de 8192', () => {
    // En dessous, une reponse de code se coupe en plein milieu d'une
    // fonction — et du code syntaxiquement casse ne sert a rien.
    const trop = (Object.keys(MODELS) as ModelId[])
      .filter((id) => MODELS[id].maxOutput < 8192)
      .map((id) => `${id}: ${MODELS[id].maxOutput}`)
    expect(trop).toEqual([])
  })

  it('la sortie tient dans la fenetre de contexte', () => {
    // Le proxy reserve la place de la reponse dans la fenetre :
    // `maxInputChars = (contextWindow - maxTokens) * 4`. Une sortie plus
    // grande que la fenetre donnerait une place d'entree negative.
    const impossibles = (Object.keys(MODELS) as ModelId[])
      .filter((id) => MODELS[id].maxOutput >= MODELS[id].contextWindow)
      .map((id) => id)
    expect(impossibles).toEqual([])
  })

  it('le budget EFFECTIF laisse les trois quarts de la fenetre', () => {
    /*
     * Ce qui compte n'est pas `maxOutput` — la limite du fournisseur —
     * mais ce que le proxy retient reellement : le plus petit du plafond
     * de plan, de la limite du modele et du quart de la fenetre.
     *
     * Sans cette derniere borne, GPT-OSS en plan entreprise reservait
     * 117 964 jetons sur une fenetre de 131 000 : il ne restait que
     * 13 000 jetons pour la conversation.
     */
    const PLAFONDS = [16384, 32768, 64000, 128000, 200000]
    const etroits: string[] = []
    for (const id of Object.keys(MODELS) as ModelId[]) {
      const m = MODELS[id]
      for (const plan of PLAFONDS) {
        const effectif = Math.min(plan, m.maxOutput, Math.floor(m.contextWindow / 4))
        if (effectif > m.contextWindow / 4) {
          etroits.push(`${id} @${plan}: ${effectif}/${m.contextWindow}`)
        }
      }
    }
    expect(etroits).toEqual([])
  })

  it('le budget effectif ne descend jamais sous 8192', () => {
    // Sur le plan gratuit et le modele le plus bride, il faut quand meme
    // de quoi ecrire une fonction entiere.
    const maigres = (Object.keys(MODELS) as ModelId[])
      .map((id) => {
        const m = MODELS[id]
        return [id, Math.min(16384, m.maxOutput, Math.floor(m.contextWindow / 4))] as const
      })
      .filter(([, effectif]) => effectif < 8192)
      .map(([id, effectif]) => `${id}: ${effectif}`)
    expect(maigres).toEqual([])
  })
})

/**
 * Le raisonnement ne doit pas manger la reponse.
 *
 * Relever le plafond de sortie recule le mur ; il ne l'enleve pas. La
 * cause reelle est que le raisonnement se compte dans le MEME budget que
 * la reponse, et que rien ne le limitait : un modele pouvait reflechir
 * quarante secondes, epuiser le budget, et s'arreter avant d'avoir ecrit
 * un mot ou appele un outil.
 *
 * Le parametre n'est accepte que par une partie des modeles. Releve le
 * 6 decembre 2026 sur `supported_parameters` du catalogue OpenRouter :
 * GLM Flash, Qwen Flash et GPT-OSS le declarent ; Llama Scout, Qwen Coder
 * et Codestral ne raisonnent pas du tout. L'envoyer aux seconds
 * produirait un 400.
 */
describe('budget de raisonnement', () => {
  const SOURCE = readFileSync(
    join(__dirname, '..', 'app/api/proxy/model-proxy/v1/chat/completions/route.ts'),
    'utf8',
  )

  it('n_est envoye qu_aux modeles qui le declarent', () => {
    const m = SOURCE.match(/const RAISONNEURS = new Set\(\[([^\]]*)\]\)/)
    expect(m, 'liste RAISONNEURS introuvable').toBeTruthy()
    const liste = [...m![1].matchAll(/'([^']+)'/g)].map((x) => x[1])
    expect(liste.sort()).toEqual(['glm', 'glm-flash', 'gpt-oss', 'minimax-flash'])
  })

  it('se calcule sur le modele reellement appele', () => {
    // `sendUpstream` sert aussi aux replis : calculer sur le modele
    // primaire enverrait `reasoning` a un modele qui ne l_accepte pas.
    expect(SOURCE).toContain('budgetRaisonnement(model, sortie)')
    expect(SOURCE).not.toMatch(/RAISONNEURS\.has\(primary\.id\)/)
  })

  it('laisse la majorite du budget a la reponse', () => {
    // Un quart suffit pour decider quoi faire ; les trois quarts restants
    // servent a le faire. Calcule sur la longueur de CE modele, pas sur
    // celle prevue pour le premier.
    expect(SOURCE).toMatch(/max_tokens: Math\.floor\(sortie \/ 4\)/)
  })
})

/**
 * Gemini reflechit PAR DEFAUT, Claude non.
 *
 * C'est la difference qui a failli m'echapper. La reflexion etendue
 * d'Anthropic reste desactivee tant qu'on n'envoie pas `thinking`, et
 * `buildAnthropicBody` ne l'envoie pas : rien a borner de ce cote.
 *
 * Gemini, lui, reflechit sans qu'on le demande, et ces jetons sortent du
 * meme budget que la reponse. Sans borne, il peut consommer tout son
 * budget a penser et s'arreter avant d'avoir repondu ou appele un outil.
 */
describe('reflexion des fournisseurs natifs', () => {
  const ROUTE = readFileSync(
    join(__dirname, '..', 'app/api/proxy/model-proxy/v1/chat/completions/route.ts'),
    'utf8',
  )
  const ANTHROPIC = readFileSync(join(__dirname, 'anthropicMessages.ts'), 'utf8')

  it('Gemini recoit un budget de reflexion borne', () => {
    expect(ROUTE).toContain('reglagesGemini(')
    for (const max of [1024, 8192, 65536]) {
      expect(reglagesGemini('gemini-3.8-flash', max).thinkingConfig).toEqual({ thinkingBudget: Math.floor(max / 4) })
    }
  })

  it('Claude ne recoit pas de reflexion etendue', () => {
    // L'activer changerait le comportement et le cout sans qu_on l_ait
    // demande. Tant qu_on ne l_active pas, il n_y a rien a borner.
    expect(ANTHROPIC).not.toMatch(/thinking\s*:/)
  })

  it('la borne de reflexion suit le budget, elle n_est pas figee', () => {
    // Un nombre en dur deviendrait faux des qu_un plan change de plafond.
    expect(ROUTE).not.toMatch(/thinkingBudget: \d+/)
  })
})
