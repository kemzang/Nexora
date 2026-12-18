import { beforeEach, describe, expect, it, vi } from 'vitest'

// Un faux cache en memoire, a la place d'Upstash.
const magasin = new Map<string, unknown>()
vi.mock('@/lib/upstash-cache', () => ({
  cacheGetMany: async (cles: string[]) => cles.map((c) => (magasin.has(c) ? magasin.get(c) : null)),
  cacheSetMany: async (entrees: [string, unknown][]) => {
    for (const [c, v] of entrees) magasin.set(c, JSON.parse(JSON.stringify(v)))
  },
}))

import {
  capterRaisonnement,
  fusionnerDetails,
  lireReponseComplete,
  memoriser,
  reinjecter,
  retrouver,
} from './memoire-raisonnement'
import { buildGeminiContents } from './flux-fournisseurs'

const enc = new TextEncoder()
const sse = (...morceaux: any[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const m of morceaux) c.enqueue(enc.encode(`data: ${JSON.stringify(m)}\n\n`))
      c.enqueue(enc.encode('data: [DONE]\n\n'))
      c.close()
    },
  })
const delta = (d: any) => ({ choices: [{ index: 0, delta: d }] })
const lireTout = async (flux: ReadableStream<Uint8Array>) => new Response(flux).text()

const historique = (idAppel: string) => [
  { role: 'system', content: 'Tu es un agent.' },
  { role: 'user', content: 'Corrige le bug.' },
  { role: 'assistant', content: '', tool_calls: [{ id: idAppel, type: 'function', function: { name: 'Bash', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: idAppel, content: 'resultat' },
]

beforeEach(() => magasin.clear())

describe('memoire de la reflexion', () => {
  it('laisse passer le flux tel quel et garde la reflexion de DeepSeek', async () => {
    let garde: any = null
    const flux = sse(
      delta({ reasoning_content: 'Je dois lire ' }),
      delta({ reasoning_content: 'le fichier.' }),
      delta({ tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name: 'Bash', arguments: '' } }] }),
    )
    const texte = await lireTout(capterRaisonnement(flux, (r, ids) => (garde = { r, ids })))
    expect(texte).toContain('reasoning_content')
    expect(texte).toContain('[DONE]')
    expect(garde).toEqual({ r: { texte: 'Je dois lire le fichier.' }, ids: ['call_1'] })
  })

  it("ne garde rien d'une reponse sans appel d'outil", async () => {
    const surFin = vi.fn()
    await lireTout(capterRaisonnement(sse(delta({ reasoning_content: 'x' }), delta({ content: 'Fini.' })), surFin))
    expect(surFin).not.toHaveBeenCalled()
  })

  it("rend la reflexion a DeepSeek a l'etape suivante, et dit que le tour est complet", async () => {
    await memoriser('u1', { texte: 'Je dois lire le fichier.' }, ['call_1'])
    const trouves = await retrouver('u1', historique('call_1'))
    expect(trouves.tourComplet).toBe(true)
    const msgs = reinjecter(historique('call_1'), trouves, 'DeepSeek')
    expect(msgs[2].reasoning_content).toBe('Je dois lire le fichier.')
    expect(msgs[1]).toEqual(historique('call_1')[1])
  })

  it("dit que le tour est incomplet si une reflexion manque (DeepSeek ne reflechira pas)", async () => {
    const trouves = await retrouver('u1', historique('call_inconnu'))
    expect(trouves.tourComplet).toBe(false)
  })

  it("ne melange pas les utilisateurs", async () => {
    await memoriser('u1', { texte: 'secret' }, ['call_1'])
    const trouves = await retrouver('u2', historique('call_1'))
    expect(trouves.parPosition.size).toBe(0)
  })

  it('rend reasoning_details aux modeles OpenRouter, fusionnes depuis le flux', async () => {
    let garde: any = null
    const flux = sse(
      delta({ reasoning_details: [{ type: 'reasoning.text', text: 'Pre', index: 0 }] }),
      delta({ reasoning_details: [{ type: 'reasoning.text', text: 'mier pas', index: 0, signature: 'sig' }] }),
      delta({ tool_calls: [{ index: 0, id: 'call_or', type: 'function', function: { name: 'Read', arguments: '' } }] }),
    )
    await lireTout(capterRaisonnement(flux, (r, ids) => (garde = { r, ids })))
    await memoriser('u1', garde.r, garde.ids)
    const msgs = reinjecter(historique('call_or'), await retrouver('u1', historique('call_or')), 'OpenRouter')
    expect(msgs[2].reasoning_details).toEqual([{ type: 'reasoning.text', text: 'Premier pas', index: 0, signature: 'sig' }])
    expect(msgs[2].reasoning_content).toBeUndefined()
  })

  it('rend sa vraie signature a Gemini, au lieu de la valeur de contournement', async () => {
    let garde: any = null
    const flux = sse(delta({ tool_calls: [{ index: 0, id: 'call_g1', type: 'function', function: { name: 'Bash', arguments: '{}' } }] }))
    await lireTout(capterRaisonnement(flux, (r, ids) => (garde = { r, ids }), () => ({ id: 'call_g1', signature: 'VRAIE' })))
    await memoriser('u1', garde.r, garde.ids)
    const trouves = await retrouver('u1', historique('call_g1'))
    const contenus = buildGeminiContents(historique('call_g1'), trouves.signatures)
    const appel = contenus.find((c) => c.role === 'model')!.parts.find((p: any) => p.functionCall)
    expect(appel.thoughtSignature).toBe('VRAIE')
    // Sans signature gardee, toujours la valeur documentee par Google.
    const sans = buildGeminiContents(historique('call_g1'))
    expect(sans.find((c) => c.role === 'model')!.parts.find((p: any) => p.functionCall).thoughtSignature)
      .toBe('skip_thought_signature_validator')
  })

  it("ne touche pas a l'historique pour Anthropic", async () => {
    await memoriser('u1', { texte: 'x' }, ['call_1'])
    const h = historique('call_1')
    expect(reinjecter(h, await retrouver('u1', h), 'Anthropic')).toBe(h)
  })

  it('lit aussi une reponse non diffusee', () => {
    const { r, ids } = lireReponseComplete({
      choices: [{ message: { reasoning_content: 'pense', tool_calls: [{ id: 'c9', function: { name: 'Bash' } }] } }],
    })
    expect(r).toEqual({ texte: 'pense' })
    expect(ids).toEqual(['c9'])
  })

  it('fusionne les blocs par index', () => {
    expect(
      fusionnerDetails([], [{ index: 0, text: 'a' }, { index: 1, text: 'x' }, { index: 0, text: 'b' }]),
    ).toEqual([{ index: 0, text: 'ab' }, { index: 1, text: 'x' }])
  })
})
