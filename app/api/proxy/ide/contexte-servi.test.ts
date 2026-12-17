import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * L'assistant heberge doit servir les fournisseurs `@`.
 *
 * `core/config/default.ts` en declare sept — mais ce fichier ne vaut que
 * pour le profil local, un reliquat de Continue que personne n'utilise en
 * production. La configuration reellement recue par les utilisateurs
 * connectes vient d'ici, et ce champ valait `[]`.
 *
 * Consequence constatee le 23 novembre 2026 : aucun utilisateur n'avait
 * jamais vu `@web`, dont la cle Tavily est payee et le point d'entree
 * (/api/proxy/web) deploye depuis des semaines. Le menu `@` n'offrait que
 * les huit fournisseurs charges d'office par le coeur.
 */
const SOURCE = readFileSync(
  join(process.cwd(), 'app/api/proxy/ide/list-assistants/route.ts'),
  'utf8',
)

describe('fournisseurs de contexte servis', () => {
  it('n en sert plus une liste vide', () => {
    expect(SOURCE).not.toMatch(/context:\s*\[\s*\]/)
  })

  it('sert la recherche web, qui est payee', () => {
    expect(SOURCE).toContain("{ provider: 'web' }")
  })

  it.each(['folder', 'open', 'url', 'search', 'tree'])(
    'sert %s',
    (nom) => {
      expect(SOURCE).toContain(`{ provider: '${nom}' }`)
    },
  )

  it('sert codebase sans modele d embeddings cote serveur', () => {
    // Verifie dans le moteur le 17 decembre 2026 : VS Code ajoute et
    // selectionne lui-meme un modele local (transformers.js,
    // core/config/yaml/loadYaml.ts et selectedModels.ts) ; IntelliJ, sans
    // modele `embed`, cherche par mots-cles (core/context/retrieval/
    // retrieval.ts : `includeEmbeddings` faux). Aucun des deux n'echoue.
    // Servir un embedder payant ici serait une autre decision.
    expect(SOURCE.includes("{ provider: 'codebase' }")).toBe(true)
    expect(/roles[^\n]*\bembed\b/.test(SOURCE)).toBe(false)
  })

  it('affiche dans le YAML ce qui est reellement applique', () => {
    // La regle que le fichier pose deja pour les roles : ce que
    // l'utilisateur lit doit correspondre a la config appliquee.
    expect(SOURCE).toContain('`context:`')
    expect(SOURCE).toContain('context.map')
  })
})
