import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

/**
 * Les liens « Learn more » de l'extension menaient vers docs.nexora.dev,
 * un domaine qui n'est pas le notre. Ils pointent maintenant sur ces pages
 * et ces ancres. Ce test casse si l'une d'elles disparait ou change de nom,
 * avant qu'un utilisateur ne tombe sur une page vide.
 *
 * La liste doit suivre les appels a `nexoraDocsUrl` dans le depot de
 * l'extension (gui/, extensions/, core/).
 */
const LIENS_DE_L_EXTENSION: Array<[string, string | null]> = [
  ['chat/quick-start', null],
  ['autocomplete/quick-start', null],
  ['edit/quick-start', null],
  ['models', 'chat'],
  ['models', 'autocomplete'],
  ['models', 'edit'],
  ['models', 'apply'],
  ['models', 'embed'],
  ['models', 'rerank'],
  ['models', 'your-own-models'],
  ['models', 'azure-openai'],
  ['models', 'moonshot'],
  ['context', 'codebase-indexing'],
  ['context', 'mentions'],
  ['context', 'slash-commands'],
  ['settings', 'config-file'],
]

describe("pages de documentation appelees par l'extension", () => {
  for (const [page, ancre] of LIENS_DE_L_EXTENSION) {
    it(`/docs/${page}${ancre ? `#${ancre}` : ''}`, () => {
      const fichier = join(process.cwd(), 'app/docs', page, 'page.tsx')
      expect(existsSync(fichier), `page absente : ${fichier}`).toBe(true)
      if (ancre) {
        expect(readFileSync(fichier, 'utf8')).toMatch(new RegExp(`id="${ancre}"`))
      }
    })
  }
})
