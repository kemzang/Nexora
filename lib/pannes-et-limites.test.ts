import { describe, expect, it, vi } from 'vitest'
import { buildAnthropicBody } from './anthropicMessages'
import { garderCeuxQuiTiennent } from './fenetre-repli'
import { anthropicStreamToOpenAI, buildGeminiContents, geminiNonStreamingToOpenAI, geminiStreamToOpenAI } from './flux-fournisseurs'
import { compterAppelQuotidien, messageLimiteAtteinte, secondesAvantMinuitUtc } from './limite-quotidienne'
import { MODELS, computeCreditsConsumed } from './models'
import { reparerMessages } from './reparer-messages'
import { delaiAvantNouvelEssai, echecDuCompte, essayerDansLOrdre, sortieAbordable, sortiePourLeModele, vautUnAutreEssai } from './repli'
import { trackSseUsage, type SseUsage } from './sseUsage'

/**
 * Pannes a chaque etape, valeurs limites et flux coupes n'importe ou.
 *
 * Ecrits le 31 decembre 2026 apres un test de mutation : on casse le code
 * expres, et chaque casse que les tests laissaient passer est devenue un cas.
 */

const A = { id: 'a', p: 'A' }
const B = { id: 'b', p: 'B' }
const corpsCoupe = (status: number) =>
  new Response(new ReadableStream({ start: (c) => c.error(new Error('coupe')) }), { status })

function essayer(envoyer: (id: string, fois: number) => Response, plus: Record<string, any> = {}) {
  const appels: string[] = []
  const attentes: number[] = []
  const issue = essayerDansLOrdre({
    candidats: [A, B],
    max: 3,
    fournisseur: (c) => c.p,
    preparer: async () => ({ clefDuClient: false }),
    envoyer: async (c) => {
      appels.push(c.id)
      return envoyer(c.id, appels.filter((x) => x === c.id).length)
    },
    attendre: async (ms) => void attentes.push(ms),
    ...plus,
  })
  return { issue, appels, attentes }
}

describe('repli : une panne a chaque point', () => {
  it.each([
    ['connexion refusee', () => { throw new Error('dns') }],
    ['corps coupe sur une erreur 500', () => corpsCoupe(500)],
    ['corps coupe sur un 402', () => corpsCoupe(402)],
    ['modele retire (404)', () => new Response('model not found', { status: 404 })],
    ['delai depasse (408)', () => new Response('', { status: 408 })],
    ['droit refuse (403)', () => new Response('permission denied', { status: 403 })],
  ])('%s : le modele suivant repond', async (_, panne) => {
    const { issue } = essayer((id) => (id === 'a' ? panne() : new Response('ok')))
    expect((await issue).gagnant?.candidat.id).toBe('b')
  })

  it('notre base tombe pendant la preparation : le modele suivant repond', async () => {
    const muet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { issue } = essayer(() => new Response('ok'), {
      preparer: async (c: typeof A) => {
        if (c.id === 'a') throw new Error('base')
        return { clefDuClient: false }
      },
    })
    const r = await issue
    expect(r.gagnant?.candidat.id).toBe('b')
    expect(r.dernierEchec).toMatchObject({ status: 503 })
    muet.mockRestore()
  })

  it('un contenu refuse par moderation n\'est pas represente ailleurs', async () => {
    const { issue, appels } = essayer(() => new Response('input flagged by moderation', { status: 403 }))
    expect((await issue).gagnant).toBeNull()
    expect(appels).toEqual(['a'])
  })

  it('une coupure breve : on attend, puis le MEME modele repond', async () => {
    const reussis: string[] = []
    const { issue, appels, attentes } = essayer(
      (_, fois) => (fois === 1 ? new Response('', { status: 503 }) : new Response('ok')),
      { surSucces: (c: typeof A) => reussis.push(c.id) },
    )
    const r = await issue
    expect(r.gagnant?.candidat.id).toBe('a')
    expect(await r.gagnant?.reponse.text()).toBe('ok')
    expect(appels).toEqual(['a', 'a'])
    expect(attentes).toEqual([400])
    expect(reussis).toEqual(['a'])
  })

  it('signale chaque echec avec son texte, et s\'arrete au plafond', async () => {
    const echecs: any[] = []
    const { issue, appels } = essayer(() => new Response('occupe', { status: 429 }), {
      max: 1,
      surEchec: (c: typeof A, s: number, t: string, r: boolean) => echecs.push([c.id, s, t, r]),
    })
    expect((await issue).gagnant).toBeNull()
    expect(appels).toEqual(['a'])
    expect(echecs).toEqual([['a', 429, 'occupe', true]])
  })
})

describe('repli : valeurs limites', () => {
  const r = (status: number, entetes: Record<string, string> = {}) => new Response('', { status, headers: entetes })
  it.each([
    [499, {}, null],
    [500, {}, 400],
    [504, {}, null],
    [429, {}, null],
    [429, { 'retry-after': '5' }, 5000],
    [429, { 'retry-after': '6' }, null],
    [429, { 'retry-after-ms': '5000' }, 5000],
    [429, { 'retry-after-ms': '5001' }, null],
    [429, { 'retry-after': '-3' }, 0],
    [429, { 'retry-after': 'Wed, 21 Oct 2099 07:28:00 GMT' }, null],
    [402, { 'retry-after': '1' }, null],
  ])('statut %i %o : attente %s', (status, entetes, attendu) => {
    expect(delaiAvantNouvelEssai(r(status, entetes as Record<string, string>))).toBe(attendu)
  })

  it('compte ou requete ?', () => {
    const vide = 'Your credit balance is too low'
    for (const s of [400, 403, 429]) expect([s, echecDuCompte(s, vide), echecDuCompte(s, 'x')]).toEqual([s, true, false])
    expect([401, 402, 404, 430, 500].map((s) => echecDuCompte(s, ''))).toEqual([true, true, false, false, false])
    expect(echecDuCompte(500, vide)).toBe(false)
    expect([400, 405, 409, 413, 422, 499].map((s) => vautUnAutreEssai(s, 'x'))).toEqual(Array(6).fill(false))
    expect([401, 402, 403, 404, 408, 429, 500, 503].map((s) => vautUnAutreEssai(s, 'x'))).toEqual(Array(8).fill(true))
  })

  it('longueur de reponse', () => {
    const m = { maxOutput: 100, contextWindow: 1000 }
    expect([99, 100, 101].map((n) => sortiePourLeModele(n, m))).toEqual([99, 100, 100])
    expect(sortiePourLeModele(500, { maxOutput: 900, contextWindow: 1000 })).toBe(250)
    expect(sortiePourLeModele(0, m)).toBe(1)
    // 285 * 0,9 = 256,5 ; 284 * 0,9 = 255,6
    expect(sortieAbordable(402, 'can only afford 285')).toBe(256)
    expect(sortieAbordable(402, 'can only afford 284')).toBeNull()
  })

  it('un modele qui tient tout juste est garde, un caractere de plus l\'ecarte', () => {
    const petit = { id: 'petit', contextWindow: 1000 }
    const grand = { id: 'grand', contextWindow: 9000 }
    expect(garderCeuxQuiTiennent([petit, grand], 3600, 100)).toEqual([petit, grand])
    expect(garderCeuxQuiTiennent([petit, grand], 3601, 100)).toEqual([grand])
    expect(garderCeuxQuiTiennent([{ id: 'x', contextWindow: 10 }, grand], 1, 50)).toEqual([grand])
  })
})

describe('limite quotidienne : valeurs limites', () => {
  const midi = new Date('2026-12-31T12:00:00Z')
  it('le dernier appel permis passe, le suivant non', async () => {
    const a = await compterAppelQuotidien('u', 'free', async () => 200, midi)
    const b = await compterAppelQuotidien('u', 'free', async () => 201, midi)
    expect([a.autorise, b.autorise]).toEqual([true, false])
  })
  it('compteur en panne ou forfait inconnu : on laisse passer', async () => {
    expect(await compterAppelQuotidien('u', 'free', async () => null, midi)).toMatchObject({ autorise: true, utilise: 0, limite: 200 })
    expect(await compterAppelQuotidien('u', 'inconnu' as any, async () => 9e9, midi)).toMatchObject({ autorise: true, utilise: 0, limite: null })
  })
  it('la remise a zero est annoncee justement', () => {
    expect(secondesAvantMinuitUtc(new Date('2026-12-31T23:59:59.999Z'))).toBe(1)
    expect(secondesAvantMinuitUtc(new Date('2026-12-31T00:00:00Z'))).toBe(86400)
    const m = (resetDans: number) => messageLimiteAtteinte({ autorise: false, utilise: 201, limite: 200, resetDans }, 'free')
    expect(m(3600)).toContain('less than an hour')
    expect(m(3601)).toContain('about 2 hours')
  })
})

describe('credits', () => {
  it('jamais NaN ni negatif, meme avec un decompte absurde', () => {
    const V = [0, 1, -1, NaN, Infinity, 100_000, 100_001, undefined as any, null as any]
    for (const id of [...Object.keys(MODELS), 'inconnu']) {
      for (const a of V) for (const b of V) for (const c of V) {
        const x = computeCreditsConsumed(id, a, b, c)
        expect(Number.isFinite(x) && x >= 0, `${id} ${a} ${b} ${c} -> ${x}`).toBe(true)
      }
    }
  })
  it('plus de texte ne coute jamais moins, et le cache jamais plus', () => {
    for (const id of Object.keys(MODELS)) {
      let avant = 0
      for (const n of [0, 1, 999, 99_999, 100_000, 100_001, 250_000]) {
        const x = computeCreditsConsumed(id, n, 50)
        expect(x).toBeGreaterThanOrEqual(avant)
        expect(computeCreditsConsumed(id, n, 50, n)).toBeLessThanOrEqual(x)
        avant = x
      }
    }
  })
})

const ev = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`
function flux(texte: string, taille = 1e9): ReadableStream<Uint8Array> {
  const o = new TextEncoder().encode(texte)
  return new ReadableStream({
    start(c) {
      for (let i = 0; i < o.length; i += taille) c.enqueue(o.slice(i, i + taille))
      c.close()
    },
  })
}
const lire = async (s: ReadableStream<Uint8Array>) =>
  (await new Response(s).text()).replace(/"created":\d+|chatcmpl-g?\d+|call_g\d+/g, '')

describe('flux', () => {
  const gemini =
    ev({ candidates: [{ content: { parts: [{ text: 'é😀' }, { text: 'je pense', thought: true }] } }] }) +
    ev({
      candidates: [{ content: { parts: [{ functionCall: { name: 'f', args: { a: 'à' } } }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20, thoughtsTokenCount: 300 },
    })
  const claude =
    ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'é😀' } }) +
    ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 9 } })

  it.each([1, 2, 3, 7, 50])('coupe tous les %i octets, le resultat est le meme', async (n) => {
    for (const [src, f] of [[gemini, geminiStreamToOpenAI], [claude, anthropicStreamToOpenAI]] as const) {
      expect(await lire(f(flux(src, n), 'm'))).toBe(await lire(f(flux(src), 'm')))
    }
  })

  it('la reflexion de Gemini est comptee : Google nous la facture', async () => {
    const usage: SseUsage = {}
    await lire(geminiStreamToOpenAI(flux(gemini), 'm', usage))
    expect(usage).toMatchObject({ inputTokens: 10, outputTokens: 320 })
    const entier = geminiNonStreamingToOpenAI({ usageMetadata: { candidatesTokenCount: 20, thoughtsTokenCount: 300 } }, 'm')
    expect(entier.usage.completion_tokens).toBe(320)
    expect(geminiNonStreamingToOpenAI({}, 'm').usage.completion_tokens).toBe(0)
  })

  it('un Stop pendant la reflexion ou l\'ecriture d\'un fichier est compte', async () => {
    const usage: SseUsage = {}
    let estime = 0
    const src =
      ev({ choices: [{ delta: { reasoning_content: 'x'.repeat(40) } }] }) +
      ev({ choices: [{ delta: { tool_calls: [{ function: { arguments: 'y'.repeat(80) } }] } }] }) +
      ev({ choices: [{ delta: { content: 'z'.repeat(4) } }] })
    await lire(trackSseUsage(flux(src), usage, async (n) => void (estime = n)))
    expect(usage.outputChars).toBe(124)
    expect(estime).toBe(31)
  })
})

describe('historique abime', () => {
  const appel = (args: unknown) => ({ id: 'x', type: 'function', function: { name: 'f', arguments: args } })
  it.each(['null', '[]', '5', '', '{"a":', undefined])('arguments %s : un objet vide part chez Claude et Gemini', (args) => {
    const m = [{ role: 'user', content: 'a' }, { role: 'assistant', content: null, tool_calls: [appel(args)] }, { role: 'tool', tool_call_id: 'x', content: 'r' }]
    expect(buildGeminiContents(m)[1].parts[0].functionCall.args).toEqual({})
    const corps = JSON.stringify(buildAnthropicBody({ messages: m, max_tokens: 9 }, 'm'))
    expect(corps).toContain('"input":{}')
  })
  it('un appel sans fonction est retire, les bons restent', () => {
    const m = [{ role: 'assistant', content: null, tool_calls: [null, { id: 'z' }] }, { role: 'assistant', content: 'b', tool_calls: [{ id: 'z' }, appel('{}')] }]
    expect(reparerMessages(m)).toMatchObject([{ role: 'assistant', content: '' }, { content: 'b', tool_calls: [{ id: 'x' }] }, { role: 'tool', tool_call_id: 'x' }])
    expect(reparerMessages(m)[0]).not.toHaveProperty('tool_calls')
  })
})
