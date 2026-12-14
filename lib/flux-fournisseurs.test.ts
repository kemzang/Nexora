import { describe, expect, it } from 'vitest'
import {
  anthropicNonStreamingToOpenAI, anthropicStreamToOpenAI, buildGeminiContents, geminiStreamToOpenAI,
} from './flux-fournisseurs'

const flux = (...evs: unknown[]) =>
  new Blob(evs.map((e) => `data: ${JSON.stringify(e)}\n\n`)).stream() as ReadableStream<Uint8Array>
const lire = async (s: ReadableStream<Uint8Array>) =>
  (await new Response(s).text()).split('\n').filter((l) => l.startsWith('data: {')).map((l) => JSON.parse(l.slice(6)))
const fin = (evs: any[]) => evs.map((e) => e.choices?.[0]?.finish_reason).filter(Boolean)

describe('raison de fin', () => {
  it.each([['max_tokens', 'length'], ['end_turn', 'stop'], ['tool_use', 'tool_calls'], ['refusal', 'content_filter']])(
    'Claude %s -> %s', async (brut, attendu) => {
      const evs = await lire(anthropicStreamToOpenAI(
        flux({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'a' } }, { type: 'message_delta', delta: { stop_reason: brut } }), 'm'))
      expect(fin(evs)).toEqual([attendu])
      expect(anthropicNonStreamingToOpenAI({ content: [], stop_reason: brut }, 'm').choices[0].finish_reason).toBe(attendu)
    })

  it('Claude surcharge en plein flux : l erreur est transmise', async () => {
    const evs = await lire(anthropicStreamToOpenAI(flux({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }), 'm'))
    expect(evs[0].error.message).toBe('Overloaded')
  })

  const gemini = (finishReason: string, ...parts: any[]) =>
    lire(geminiStreamToOpenAI(flux({ candidates: [{ content: { parts }, finishReason }] }), 'm'))
  it('Gemini : coupe, outil, fin normale', async () => {
    expect(fin(await gemini('MAX_TOKENS', { text: 'a' }))).toEqual(['length'])
    expect(fin(await gemini('STOP', { functionCall: { name: 'f', args: {} } }))).toEqual(['tool_calls'])
    expect(fin(await gemini('STOP', { text: 'a' }))).toEqual(['stop'])
  })
  it('Gemini : les pensees ne sont pas la reponse', async () => {
    const evs = await gemini('STOP', { text: 'je pense', thought: true }, { text: 'oui' })
    expect(evs.map((e: any) => e.choices[0].delta.content).filter(Boolean)).toEqual(['oui'])
  })
})

it('Gemini : appel signe, et reponse reliee par le nom', () => {
  const c = buildGeminiContents([
    { role: 'user', content: 'lis' },
    { role: 'assistant', content: '', tool_calls: [{ id: 'c1', function: { name: 'read_file', arguments: '{"p":1}' } }] },
    { role: 'tool', tool_call_id: 'c1', content: 'x' },
  ])
  expect(c[1].parts[0].thoughtSignature).toBeTruthy()
  expect(c[2].parts[0].functionResponse.name).toBe('read_file')
})
