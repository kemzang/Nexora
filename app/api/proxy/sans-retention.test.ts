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
  if (motifs.some((m) => m.test(fragment))) return true

  /*
   * Et le cas par la CLE, pas par la valeur.
   *
   * `messages: trimmedMessages` ecrit du contenu, mais aucun des motifs
   * ci-dessus ne le voit : ils cherchent un nom connu en position de
   * valeur, et `trimmedMessages` n'en est pas un. C'est exactement ce qui
   * a laisse passer la synchronisation des sessions.
   *
   * On regarde donc aussi la clef, en laissant passer ce qui est
   * manifestement une mesure : `.length`, un appel a Math, un nombre.
   */
  for (const m of fragment.matchAll(
    new RegExp(`\\b(${NOMS}|content)\\s*:\\s*([^,\\n}]+)`, 'g'),
  )) {
    const valeur = m[2].trim()
    if (/\.length\b|^Math\.|^\d/.test(valeur)) continue
    return true
  }
  return false
}

describe('aucune retention du contenu', () => {
  const sources = fichiers('app/api/proxy')

  it('couvre bien les routes du proxy', () => {
    expect(sources.length).toBeGreaterThan(3)
  })

  /**
   * Couvre insert, upsert ET update.
   *
   * Le premier jet ne regardait que `.insert(`, et laissait donc passer la
   * route de synchronisation des sessions, qui faisait un `.upsert(` avec
   * le contenu des conversations. La promesse « rien n'est ecrit en base »
   * n'etait vraie que parce que cette route echouait sur un nom de colonne
   * inexistant — une verite par accident, qu'un correctif bien intentionne
   * aurait annulee sans que personne le remarque.
   */
  it('aucune ecriture en base ne porte le contenu', () => {
    const fautes: string[] = []
    for (const f of sources) {
      const code = codeSeul(readFileSync(f, 'utf8'))
      for (const m of code.matchAll(/\.(insert|upsert|update)\(\s*\{([\s\S]*?)\}\s*[,)]/g)) {
        if (porteDuContenu(m[2])) fautes.push(`${f} → .${m[1]}(${m[2].slice(0, 70)}…)`)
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
