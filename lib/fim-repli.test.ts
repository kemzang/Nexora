import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  attendrePremierMot,
  completerParLeChat,
  deepseekEnPause,
  mettreDeepseekEnPause,
  nettoyerInsertion,
  reinitialiserPause,
  reponseCompletions,
  statutDeBascule,
} from './fim-repli'

afterEach(() => {
  reinitialiserPause()
  vi.unstubAllGlobals()
})

describe('repli de l’autocompletion', () => {
  it('bascule sur credit epuise, cle, limite et panne ; pas sur une requete invalide', () => {
    for (const s of [401, 402, 403, 429, 500, 503]) expect(statutDeBascule(s)).toBe(true)
    for (const s of [400, 404, 422]) expect(statutDeBascule(s)).toBe(false)
  })

  it('disjoncteur : 5 minutes de pause apres un echec', () => {
    const t = 1_000_000
    expect(deepseekEnPause(t)).toBe(false)
    mettreDeepseekEnPause(t)
    expect(deepseekEnPause(t + 60_000)).toBe(true)
    expect(deepseekEnPause(t + 5 * 60_000 + 1)).toBe(false)
  })

  it('nettoie balises, ligne recopiee, debut du suffixe et arrets', () => {
    const pre = 'function add(a, b) {\n  return '
    const suf = '\n}\n'
    expect(nettoyerInsertion('a + b', pre, suf)).toBe('a + b')
    expect(nettoyerInsertion('```js\na + b\n```', pre, suf)).toBe('a + b')
    expect(nettoyerInsertion('  return a + b', pre, suf)).toBe('a + b')
    expect(nettoyerInsertion('a + b;\n}', pre, '\n}\nmodule.exports = {}')).toBe('a + b;')
    expect(nettoyerInsertion('a + b\n\nconst x = 1', pre, suf, ['\n\n'])).toBe('a + b')
  })

  it('appelle Codestral par le chat et rend le texte nettoye', async () => {
    const appels: any[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: any) => {
        appels.push({ url, body: JSON.parse(init.body) })
        return new Response(JSON.stringify({ choices: [{ message: { content: '```\na + b\n```' } }] }))
      }),
    )
    const t = await completerParLeChat({
      prompt: 'function add(a, b) {\n  return ',
      suffix: '\n}\n',
      max_tokens: 1000,
      apiKey: 'k',
    })
    expect(t).toBe('a + b')
    expect(appels[0].url).toContain('openrouter.ai/api/v1/chat/completions')
    expect(appels[0].body.model).toBe('mistralai/codestral-2508')
    expect(appels[0].body.max_tokens).toBe(256)
    expect(appels[0].body.messages[1].content).toBe('function add(a, b) {\n  return <CURSOR>\n}\n')
  })

  it('format /completions, en flux et en une fois, lisible par le client', async () => {
    const flux = await reponseCompletions('a + b', true, 'm').text()
    const lignes = flux.split('\n\n').filter(Boolean)
    expect(lignes.at(-1)).toBe('data: [DONE]')
    expect(JSON.parse(lignes[0].slice(6)).choices[0].text).toBe('a + b')
    const un = await reponseCompletions('a + b', false, 'm').json()
    expect(un.choices[0]).toEqual({ index: 0, text: 'a + b', finish_reason: 'stop' })
  })
})

describe('attendrePremierMot', () => {
  const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
  const flux = (etapes: [number, string][], annule = vi.fn()) => {
    const e = new TextEncoder()
    return new ReadableStream<Uint8Array<ArrayBuffer>>({
      async start(c) {
        for (const [ms, t] of etapes) {
          await pause(ms)
          try {
            c.enqueue(e.encode(t))
          } catch {
            return // annule entre-temps
          }
        }
        c.close()
      },
      cancel: annule,
    })
  }

  it('rend tout le flux, lignes d’attente et mots coupes compris', async () => {
    const f = await attendrePremierMot(
      flux([[0, ': keep-alive\n\n'], [5, 'da'], [5, 'ta: un\n\n'], [5, 'data: deux\n\n']]),
      500,
    )
    expect(await new Response(f).text()).toBe(': keep-alive\n\ndata: un\n\ndata: deux\n\n')
  })

  it('n’attend plus un modele qui n’envoie que des lignes vides', async () => {
    const annule = vi.fn()
    const attentes: [number, string][] = Array.from({ length: 50 }, () => [10, ': keep-alive\n\n'])
    const debut = Date.now()
    expect(await attendrePremierMot(flux(attentes, annule), 60)).toBeNull()
    expect(Date.now() - debut).toBeLessThan(400)
    expect(annule).toHaveBeenCalled()
  })

  it('un flux termine sans rien reste un flux termine', async () => {
    const f = await attendrePremierMot(flux([]), 100)
    expect(await new Response(f).text()).toBe('')
  })
})
