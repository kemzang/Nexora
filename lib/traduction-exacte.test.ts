import { describe, expect, it } from 'vitest'
import {
  anthropicNonStreamingToOpenAI,
  anthropicStreamToOpenAI,
  buildGeminiContents,
  geminiNonStreamingToOpenAI,
  geminiStreamToOpenAI,
  reglagesGemini,
} from './flux-fournisseurs'
import { readOpenAIUsage, trackSseUsage, type SseUsage } from './sseUsage'

/**
 * Ce que le client recoit, mot pour mot, pour une reponse complete de Claude
 * et de Gemini. Le test de mutation du 31 decembre 2026 a montre que la moitie
 * de ces lignes pouvait etre cassee sans qu'aucun test ne le voie, dont le
 * decompte des credits de Claude.
 */
const ev = (o: unknown, avant = '') => `${avant}data: ${JSON.stringify(o)}\n\n`
const flux = (t: string) => new Response(t).body!
const brut = (s: ReadableStream<Uint8Array>) => new Response(s).text()
async function objets(s: ReadableStream<Uint8Array>): Promise<any[]> {
  return (await brut(s)).split('\n\n').filter(Boolean).map((l) => JSON.parse(l.replace(/^data: /, '')))
}
const deltas = (o: any[]) => o.map((x) => (x.error ? x : [x.choices[0].delta, x.choices[0].finish_reason]))

describe('Claude, en direct', () => {
  const debut = (usage: object) => ev({ type: 'message_start', message: { usage } }, 'event: message_start\n')

  it('texte, deux outils, fin et decompte', async () => {
    const usage: SseUsage = {}
    const recu = await objets(
      anthropicStreamToOpenAI(
        flux(
          ': ping\n\n' +
            debut({ input_tokens: 7, cache_read_input_tokens: 100, cache_creation_input_tokens: 30, output_tokens: 1 }) +
            ev({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) +
            ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Je lis.' } }) +
            ev({ type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'hmm' } }) +
            ev({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'A', name: 'lire' } }) +
            ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"f":' } }) +
            ev({ type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'B', name: 'ecrire' } }) +
            ev({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '1}' } }) +
            ev({ type: 'content_block_delta', index: 9, delta: { type: 'input_json_delta', partial_json: 'perdu' } }) +
            // Sans retour a la ligne final : le dernier evenement compte aussi.
            ev({ type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 42 } }).trimEnd(),
        ),
        'claude-x',
        usage,
      ),
    )
    const outil = (index: number, id: string, name: string) => [
      { tool_calls: [{ index, id, type: 'function', function: { name, arguments: '' } }] },
      null,
    ]
    const suite = (index: number, a: string) => [{ tool_calls: [{ index, function: { arguments: a } }] }, null]
    expect(deltas(recu)).toEqual([
      [{ content: 'Je lis.' }, null],
      outil(0, 'A', 'lire'),
      suite(0, '{"f":'),
      outil(1, 'B', 'ecrire'),
      suite(0, '1}'),
      [{}, 'tool_calls'],
    ])
    expect(recu[0]).toMatchObject({ object: 'chat.completion.chunk', model: 'claude-x' })
    expect(Math.abs(recu[0].created - Date.now() / 1000)).toBeLessThan(5)
    expect(usage).toEqual({ inputTokens: 137, cachedInputTokens: 100, outputTokens: 42 })
  })

  it('coupe avant la fin : l\'entree et le premier decompte sont connus', async () => {
    const usage: SseUsage = {}
    await brut(anthropicStreamToOpenAI(flux(debut({ input_tokens: 7, output_tokens: 3 })), 'm', usage))
    expect(usage).toEqual({ inputTokens: 7, cachedInputTokens: 0, outputTokens: 3 })
    const vide: SseUsage = {}
    await brut(anthropicStreamToOpenAI(flux(debut({})), 'm', vide))
    expect(vide).toEqual({ inputTokens: 0, cachedInputTokens: 0 })
  })

  it('sans decompte demande, et avec des lignes illisibles, rien ne casse', async () => {
    const t = debut({ input_tokens: 1 }) + 'data: {abime\n\ndata:\n\ndata: [DONE]\n\n' + ev({ type: 'message_delta', delta: {} })
    expect(await brut(anthropicStreamToOpenAI(flux(t), 'm'))).toBe('')
  })

  it('une surcharge en plein flux est dite au client', async () => {
    const erreur = ev({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })
    expect(await objets(anthropicStreamToOpenAI(flux(erreur + ev({ type: 'error' })), 'm'))).toEqual([
      { error: { message: 'Overloaded', type: 'overloaded_error' } },
      { error: { message: 'Provider error' } },
    ])
  })
})

describe('Claude, en une fois', () => {
  it('texte, outil et decompte', () => {
    const r = anthropicNonStreamingToOpenAI(
      {
        id: 'msg_1',
        content: [{ type: 'text', text: 'a' }, { type: 'thinking', thinking: 'non' }, { type: 'text', text: 'b' }, { type: 'tool_use', id: 'A', name: 'lire', input: { f: 1 } }, { type: 'tool_use', id: 'B', name: 'vide' }],
        stop_reason: 'tool_use',
        usage: { input_tokens: 7, cache_read_input_tokens: 100, cache_creation_input_tokens: 30, output_tokens: 5 },
      },
      'claude-x',
    )
    expect(r).toMatchObject({ id: 'msg_1', object: 'chat.completion', model: 'claude-x' })
    expect(Math.abs(r.created - Date.now() / 1000)).toBeLessThan(5)
    expect(r.choices).toEqual([
      {
        index: 0,
        finish_reason: 'tool_calls',
        logprobs: null,
        message: {
          role: 'assistant',
          content: 'ab',
          tool_calls: [
            { id: 'A', type: 'function', function: { name: 'lire', arguments: '{"f":1}' } },
            { id: 'B', type: 'function', function: { name: 'vide', arguments: '{}' } },
          ],
        },
      },
    ])
    expect(r.usage).toEqual({ prompt_tokens: 137, completion_tokens: 5, total_tokens: 142, prompt_cache_hit_tokens: 100 })
  })

  it('reponse vide', () => {
    const r = anthropicNonStreamingToOpenAI({}, 'm')
    expect(r.id).toMatch(/^msg_\d+$/)
    expect(r.choices[0].message).toEqual({ role: 'assistant', content: null })
    expect(r.usage).toEqual({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, prompt_cache_hit_tokens: 0 })
  })
})

describe('Gemini, en direct', () => {
  it('texte, pensee cachee, deux outils, signature et decompte', async () => {
    const usage: SseUsage = {}
    const signatures: string[][] = []
    const recu = await objets(
      geminiStreamToOpenAI(
        flux(
          ev({ candidates: [{ content: { parts: [{ text: 'secret', thought: true }, { text: 'ok' }, { text: '' }] } }] }) +
            ev({ usageMetadata: { promptTokenCount: 50, cachedContentTokenCount: 20, candidatesTokenCount: 4 } }) +
            ev({ candidates: [{ content: { parts: [{ functionCall: { name: 'a', args: { x: 1 } }, thoughtSignature: 'SIG' }, { functionCall: { name: 'b' } }] } }] }) +
            ev({ candidates: [{ finishReason: 'STOP' }] }),
        ),
        'gemini-x',
        usage,
        (id, s) => signatures.push([id, s]),
      ),
    )
    const ids = recu.slice(1, 3).map((x) => x.choices[0].delta.tool_calls[0].id)
    expect(new Set(ids).size).toBe(2)
    expect(deltas(recu)).toEqual([
      [{ content: 'ok' }, null],
      [{ tool_calls: [{ index: 0, id: ids[0], type: 'function', function: { name: 'a', arguments: '{"x":1}' } }] }, null],
      [{ tool_calls: [{ index: 1, id: ids[1], type: 'function', function: { name: 'b', arguments: '{}' } }] }, null],
      [{}, 'tool_calls'],
    ])
    expect(signatures).toEqual([[ids[0], 'SIG']])
    expect(usage).toEqual({ inputTokens: 50, cachedInputTokens: 20, outputTokens: 4 })
  })

  it('un decompte incomplet n\'efface pas ce qui est connu', async () => {
    const usage: SseUsage = { inputTokens: 1, cachedInputTokens: 2, outputTokens: 3 }
    await brut(geminiStreamToOpenAI(flux(ev({ usageMetadata: {} })), 'm', usage))
    expect(usage).toEqual({ inputTokens: 1, cachedInputTokens: 2, outputTokens: 3 })
  })

  it('erreur et contenu bloque sont dits au client', async () => {
    const t = ev({ error: { message: 'plein', status: 'UNAVAILABLE' } }) + ev({ error: {} }) + ev({ promptFeedback: { blockReason: 'SAFETY' } })
    expect(deltas(await objets(geminiStreamToOpenAI(flux(t), 'm')))).toEqual([
      { error: { message: 'plein', type: 'UNAVAILABLE' } },
      { error: { message: 'Provider error' } },
      [{}, 'content_filter'],
    ])
  })
})

describe('Gemini, en une fois', () => {
  it('texte, outil, signature et decompte', () => {
    const signatures: string[] = []
    const parts = [{ text: 'secret', thought: true }, { text: 'a' }, { functionCall: { name: 'f', args: {} }, thoughtSignature: 'S' }, { functionCall: { name: 'g' } }]
    const r = geminiNonStreamingToOpenAI(
      { candidates: [{ content: { parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 2, totalTokenCount: 11, cachedContentTokenCount: 3 } },
      'm',
      (_, s) => signatures.push(s),
    )
    expect(r.choices[0].message.content).toBe('a')
    expect(r.choices[0].message.tool_calls.map((t: any) => t.function.name)).toEqual(['f', 'g'])
    expect(r.choices[0].finish_reason).toBe('tool_calls')
    expect(signatures).toEqual(['S'])
    expect(Math.abs(r.created - Date.now() / 1000)).toBeLessThan(5)
    expect(r.usage).toEqual({ prompt_tokens: 9, completion_tokens: 2, total_tokens: 11, prompt_cache_hit_tokens: 3 })
    // Sans personne pour recevoir la signature, rien ne casse.
    expect(() => geminiNonStreamingToOpenAI({ candidates: [{ content: { parts } }] }, 'm')).not.toThrow()
  })

  it('reponse vide', () => {
    const r = geminiNonStreamingToOpenAI({}, 'm')
    expect(r.choices[0]).toMatchObject({ message: { role: 'assistant', content: null }, finish_reason: 'stop' })
    expect(r.choices[0].message).not.toHaveProperty('tool_calls')
    expect(r.usage).toEqual({ prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, prompt_cache_hit_tokens: 0 })
  })
})

describe('vers Gemini', () => {
  it('chaque sorte de message', () => {
    const appel = { id: 'A', function: { name: 'lire', arguments: '{"f":1}' } }
    expect(
      buildGeminiContents([
        { role: 'system', content: 'cache' },
        { role: 'user', content: [{ type: 'text', text: 'vois' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }, { type: 'image_url', image_url: 'https://h/i.png' }, { type: 'image_url', image_url: {} }, { type: 'audio' }] },
        { role: 'assistant', content: 'je lis', tool_calls: [appel, { ...appel, id: 'B' }] },
        { role: 'tool', tool_call_id: 'A', content: 'un' },
        { role: 'tool', tool_call_id: 'inconnu', content: null },
        { role: 'assistant', content: 'fini' },
        { role: 'user', content: [] },
        { role: 'user', content: 5 },
      ]),
    ).toEqual([
      { role: 'user', parts: [{ text: 'vois' }, { inlineData: { mimeType: 'image/png', data: 'AAAA' } }, { fileData: { mimeType: 'image/*', fileUri: 'https://h/i.png' } }] },
      {
        role: 'model',
        parts: [
          { text: 'je lis' },
          { functionCall: { name: 'lire', args: { f: 1 } }, thoughtSignature: 'skip_thought_signature_validator' },
          { functionCall: { name: 'lire', args: { f: 1 } } },
        ],
      },
      {
        role: 'user',
        parts: [
          { functionResponse: { name: 'lire', response: { content: 'un' } } },
          { functionResponse: { name: 'tool_result', response: { content: '' } } },
        ],
      },
      { role: 'model', parts: [{ text: 'fini' }] },
      { role: 'user', parts: [{ text: '' }] },
      { role: 'user', parts: [{ text: '5' }] },
    ])
  })

  it('reglages selon la generation', () => {
    expect(reglagesGemini('gemini-4-neon', 1000, 0.2)).toEqual({ thinkingConfig: { thinkingLevel: 'medium' } })
    expect(reglagesGemini('gemini-3.1-pro', 1002, 0)).toEqual({ temperature: 0, thinkingConfig: { thinkingBudget: 250 } })
    expect(reglagesGemini('gemini-3.1-pro', 1002)).toMatchObject({ temperature: 0.7 })
  })
})

describe('decompte au format OpenAI', () => {
  it('relaie tout sauf le morceau qui ne porte que le decompte', async () => {
    const usage: SseUsage = {}
    let estime = -1
    const texte = ev({ choices: [{ delta: { content: 'abcde' } }] }, ': ping\n')
    const fin = ev({ choices: [], usage: { prompt_tokens: 3, completion_tokens: 4, cached_tokens: 2 } })
    const rendu = await brut(trackSseUsage(flux(texte + 'data: {abime\n\n' + fin + 'data: [DONE]'), usage, async (n) => void (estime = n)))
    expect(rendu).toBe(texte + 'data: {abime\n\n\ndata: [DONE]')
    expect(usage).toEqual({ inputTokens: 3, outputTokens: 4, cachedInputTokens: 2, outputChars: 5 })
    expect(estime).toBe(2)
  })

  it('le decompte sans retour a la ligne final est lu, et pas relaye', async () => {
    const usage: SseUsage = {}
    const rendu = await brut(trackSseUsage(flux('data: {"choices":[],"usage":{"prompt_tokens":3}}'), usage, async () => {}))
    expect(rendu).toBe('')
    expect(usage).toEqual({ inputTokens: 3 })
  })

  it('des champs absents n\'effacent rien', () => {
    const usage: SseUsage = { inputTokens: 1, cachedInputTokens: 2, outputTokens: 3 }
    readOpenAIUsage({ prompt_tokens: null, cached_tokens: 'x' }, usage)
    expect(usage).toEqual({ inputTokens: 1, cachedInputTokens: 2, outputTokens: 3 })
  })
})
