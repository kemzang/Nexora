import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

/**
 * La page confidentialite et la page entreprise affirment desormais, en
 * toutes lettres, que le contenu des prompts n'est jamais ecrit en base ni
 * dans les journaux. C'etait vrai au moment ou on l'a ecrit.
 *
 * Ce test est ce qui le maintient vrai. Ajouter un `console.log(messages)`
 * pour deboguer, ou glisser le prompt dans une colonne « pour analyse », est
 * le genre de changement qui parait anodin en revue et transforme une
 * promesse commerciale en mensonge — avec, au passage, une base qui contient
 * soudain le code source de tous les clients.
 */
function fichiers(racine: string): string[] {
  const sortie: string[] = []
  for (const nom of readdirSync(racine)) {
    if (nom === 'node_modules' || nom.startsWith('.')) continue
    const chemin = join(racine, nom)
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(chemin))
    else if (nom.endsWith('.ts') && !nom.endsWith('.test.ts')) sortie.push(chemin)
  }
  return sortie
}

/** Enleve commentaires et chaines, pour ne juger que le code execute. */
function codeSeul(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''")
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
}

const NOMS = '(?:messages|prompt|promptText|userContent|rawBody|suffix)'

/**
 * Ecrire la TAILLE d'un prompt n'est pas ecrire le prompt.
 *
 * Le premier jet signalait `tokens_input: Math.ceil(prompt.length / 4)` et
 * `messages_count: messages.length` — deux compteurs parfaitement legitimes,
 * et justement ce que la page confidentialite annonce conserver. Un garde
 * qui crie sur du code correct finit par etre desactive, et ne protege plus
 * rien le jour ou la vraie fuite arrive.
 *
 * On ne retient donc que le contenu passe TEL QUEL : en abrege d'objet, en
 * valeur directe, ou serialise.
 */
function porteDuContenu(fragment: string): boolean {
  const motifs = [
    // { messages } ou { prompt, ... } — abrege d'objet
    new RegExp(`(^|[{,\\s])${NOMS}\\s*(,|$|\\})`),
    // cle: messages — valeur directe, sans .length ni appel derriere
    new RegExp(`:\\s*${NOMS}\\s*(,|$|\\})`),
    // JSON.stringify(messages) et consorts
    new RegExp(`(stringify|String)\\(\\s*${NOMS}\\b`),
  ]
  return motifs.some((m) => m.test(fragment))
}

describe('aucune retention du contenu', () => {
  const sources = fichiers('app/api/proxy')

  it('couvre bien les routes du proxy', () => {
    expect(sources.length).toBeGreaterThan(3)
  })

  it('aucun insert en base ne porte le contenu', () => {
    const fautes: string[] = []
    for (const f of sources) {
      const code = codeSeul(readFileSync(f, 'utf8'))
      for (const m of code.matchAll(/\.insert\(\s*\{([\s\S]*?)\}\s*\)/g)) {
        if (porteDuContenu(m[1])) fautes.push(`${f} → .insert(${m[1].slice(0, 70)}…)`)
      }
    }
    expect(fautes, `contenu ecrit en base :\n${fautes.join('\n')}`).toEqual([])
  })

  it('aucun journal ne porte le contenu', () => {
    const fautes: string[] = []
    for (const f of sources) {
      const code = codeSeul(readFileSync(f, 'utf8'))
      for (const m of code.matchAll(/console\.(log|warn|error|info|debug)\(([^\n]*)\)/g)) {
        if (porteDuContenu(m[2])) fautes.push(`${f} → console.${m[1]}(${m[2].slice(0, 70)}…)`)
      }
    }
    expect(fautes, `contenu journalise :\n${fautes.join('\n')}`).toEqual([])
  })
})
