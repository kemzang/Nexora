import { describe, expect, it } from 'vitest'
import { amorcer, terminerProprement, type Fin } from './flux-solide'

const enc = new TextEncoder()
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms))
type Pas = string | number | Error
/** Texte : envoye ; nombre : attente en ms ; erreur : connexion perdue. */
function source(pas: Pas[], ferme = true, surAnnulation = () => {}) {
  return new ReadableStream<Uint8Array>({
    async start(c) {
      try {
        for (const p of pas) {
          if (typeof p === 'number') await attendre(p)
          else if (p instanceof Error) return c.error(p)
          else c.enqueue(enc.encode(p))
        }
        if (ferme) c.close()
      } catch { /* annule entre-temps */ }
    },
    cancel: surAnnulation,
  })
}
const d = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`
const texte = (t: string) => d({ choices: [{ delta: { content: t }, finish_reason: null }] })
const stop = d({ choices: [{ delta: {}, finish_reason: 'stop' }] })

async function passer(pas: Pas[], options: any = {}, ferme = true) {
  let fin: Fin | undefined
  const sortie = await new Response(
    terminerProprement(source(pas, ferme), { modelId: 'm', avantLe: Date.now() + 5000, surFin: (f) => (fin = f), ...options }),
  ).text()
  const raisons = sortie.split('\n').filter((l) => l.startsWith('data: {')).map((l) => JSON.parse(l.slice(6)).choices?.[0]?.finish_reason).filter(Boolean)
  return { sortie, raisons, fin, done: sortie.split('[DONE]').length - 1 }
}

describe('terminerProprement', () => {
  it('ne change rien a une reponse complete', async () => {
    const r = await passer([texte('a'), stop, 'data: [DONE]\n\n'])
    expect(r.sortie).toContain(texte('a'))
    expect(r).toMatchObject({ raisons: ['stop'], done: 1, fin: { issue: 'fini' } })
  })
  it.each<[string, Pas[], any, boolean]>([
    ['flux ferme trop tot', [texte('a')], {}, true],
    ['connexion perdue', [texte('a'), 5, new Error('reset')], {}, true],
    ['erreur du fournisseur', [texte('a'), d({ error: { message: 'Overloaded' } })], {}, false],
    ['silence', [texte('a')], { battement: 10, silenceMax: 40 }, false],
    ['cinq minutes atteintes', [texte('a')], { avantLe: Date.now() + 400 }, false],
  ])('%s : annonce une reponse a reprendre', async (_n, pas, options, ferme) => {
    const r = await passer(pas, options, ferme)
    expect(r.sortie).toContain('"content":"a"')
    expect(r).toMatchObject({ raisons: ['length'], done: 1, fin: { issue: 'interrompu' } })
  })
  it('garde la connexion en vie pendant un silence', async () => {
    const r = await passer([texte('a'), 60, stop], { battement: 15 })
    expect(r.sortie).toContain(': keepalive')
    expect(r.raisons).toEqual(['stop'])
  })
  it('recolle une ligne coupee et garde la separation des evenements', async () => {
    const tout = texte('é1') + texte('2')
    const r = await passer([tout.slice(0, 20), 2, tout.slice(20, tout.length - 1), 2, '\n', stop])
    expect(r.sortie).toContain(tout)
  })
  it('arrete le fournisseur quand le client s en va', async () => {
    let annule = false
    let fin: Fin | undefined
    const s = terminerProprement(source([texte('a')], false, () => { annule = true }), { modelId: 'm', avantLe: Date.now() + 5000, surFin: (f) => (fin = f) })
    const l = s.getReader()
    await l.read()
    await l.cancel()
    expect(annule).toBe(true)
    expect(fin?.issue).toBe('parti')
  })
})

describe('amorcer', () => {
  it('une erreur avant le premier mot devient un echec, donc un repli', async () => {
    const r = await amorcer(new Response(source([d({ type: 'message_start' }), 5, d({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })])))
    expect(r.status).toBe(529)
  })
  it('un fournisseur muet devient un 504, un flux vide un 502', async () => {
    expect((await amorcer(new Response(source([], false)), { premierOctet: 20 })).status).toBe(504)
    expect((await amorcer(new Response(source([])))).status).toBe(502)
  })
  it('rend tout le flux, sans rien perdre', async () => {
    const tout = [d({ type: 'message_start' }), d({ type: 'content_block_delta', delta: { text: 'a' } }), 5, d({ type: 'message_stop' })]
    const r = await amorcer(new Response(source(tout)))
    expect(await r.text()).toBe(tout.filter((x) => typeof x === 'string').join(''))
  })
  it('n attend pas la fin d une longue reflexion pour s engager', async () => {
    const r = await amorcer(new Response(source([d({ type: 'message_start' }), 80, d({ type: 'content_block_delta' })])), { premierMot: 20 })
    expect(r.ok).toBe(true)
    expect(await r.text()).toContain('content_block_delta')
  })
})
