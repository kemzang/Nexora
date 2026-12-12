/**
 * Tout modèle du catalogue atteint l'utilisateur.
 *
 * Les utilisateurs ne lisent jamais `lib/models.ts` : ils reçoivent la
 * réponse de `list-assistants`. Celle-ci recopiait la liste à la main, plan
 * par plan, si bien qu'un modèle ajouté au catalogue n'arrivait nulle part
 * — ni erreur, ni trace, juste un modèle que personne ne voit.
 *
 * C'est arrivé le 5 décembre 2026 en ajoutant Llama 4 Scout, Qwen3 Coder et
 * Codestral : les trois étaient au catalogue, testés et facturés
 * correctement, et absents de l'extension.
 *
 * Le fichier dérive désormais du catalogue. Ce test interdit d'y revenir.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { MODELS, type ModelId } from '@/lib/models'

const SOURCE = readFileSync(
  'app/api/proxy/ide/list-assistants/route.ts',
  'utf8',
)

describe('la config servie suit le catalogue', () => {
  it('construit la liste depuis MODELS, sans la recopier', () => {
    expect(SOURCE).toContain('Object.keys(MODELS)')
    // L'import est verifie par son CONTENU, pas par sa ligne exacte :
    // ajouter un symbole a cote de MODELS ne doit pas faire echouer un
    // test dont l'objet est « la liste vient du catalogue ».
    expect(SOURCE).toMatch(/import \{[^}]*\bMODELS\b[^}]*\} from '@\/lib\/models'/)
  })

  it("ne déclare plus de modèle à la main", () => {
    // Un `const sonnet = m('Claude Sonnet…` reviendrait à recopier le
    // catalogue, et c'est exactement ce qui dérivait.
    const declarations = [...SOURCE.matchAll(/const \w+\s*=\s*m\(/g)]
    expect(declarations).toHaveLength(0)
  })

  it("l'ordre par plan ne cite que des modèles qui existent", () => {
    // Un identifiant mal orthographié dans l'ordre produirait `MODELS[id]`
    // undefined, donc un plantage à la première requête de l'extension.
    const bloc = SOURCE.slice(SOURCE.indexOf('const ORDRE'))
    const cites = [...bloc.slice(0, bloc.indexOf('\n  }')).matchAll(/'([\w.-]+)'/g)].map(
      (m) => m[1],
    )
    expect(cites.length).toBeGreaterThan(10)
    const inconnus = cites.filter((id) => !(id in MODELS))
    expect(inconnus).toEqual([])
  })

  it('chaque plan propose un défaut parmi les modèles du catalogue', () => {
    const bloc = SOURCE.slice(SOURCE.indexOf('const ORDRE'))
    for (const plan of ['starter', 'pro', 'business', 'enterprise', 'free']) {
      // `\\s*` : prettier met un tableau de neuf entrees sur plusieurs
      // lignes. La regex d'origine exigeait le premier identifiant
      // immediatement apres le crochet, et ne voyait plus l'ordre de
      // starter des qu'il a depasse six modeles.
      const m = new RegExp(`${plan}: \\[\\s*'([\\w.-]+)'`).exec(bloc)
      expect(m, `aucun ordre défini pour ${plan}`).toBeTruthy()
      expect(MODELS[m![1] as ModelId], `${plan} propose ${m![1]}`).toBeDefined()
    }
  })

  it("l'autocomplétion part sur un modèle qui a une route FIM", () => {
    // Un seul modèle en a une côté serveur. Lui en désigner un autre
    // casserait l'autocomplétion sans rien afficher.
    expect(SOURCE).toContain("new Set<ModelId>(['deepseek-chat'])")
    expect(SOURCE).toContain("autocomplete: entree('deepseek-chat')")
  })

  it("annonce la taille de contexte de chaque modele, plafonnee", () => {
    // Sans elle, l'extension retombait sur 32 768 jetons pour presque tout le
    // catalogue, et resumait la conversation en plein travail.
    expect(SOURCE).toContain('mod.contextWindow,')
    expect(SOURCE).toContain('defaultCompletionOptions: { contextLength }')
    expect(SOURCE).toMatch(/Math\.min\(contextWindow, FENETRE_MAX_SERVIE\)/)
    for (const mod of Object.values(MODELS)) {
      expect(mod.contextWindow, mod.id).toBeGreaterThan(32_768)
    }
  })
})
