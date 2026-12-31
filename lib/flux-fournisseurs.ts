/**
 * @file Traduction des reponses Anthropic et Gemini vers le format OpenAI.
 *
 * Sorti de la route pour etre teste. Deux regles tenues partout :
 *
 *  1. La raison de fin est VRAIE. L'extension sait reprendre toute seule une
 *     reponse coupee, mais seulement si on lui dit `length`. Pour Claude on
 *     repondait toujours `stop`, et pour Gemini `tool_calls` : la reponse
 *     s'arretait au milieu d'une phrase, sans reprise ni explication.
 *  2. Un flux qui n'a pas recu de raison de fin n'est PAS termine. On ne
 *     l'invente pas : c'est lib/flux-solide.ts qui decide quoi en faire.
 */
import type { SseUsage } from './sseUsage'

export type RaisonDeFin = 'stop' | 'length' | 'tool_calls' | 'content_filter'

export function raisonAnthropic(raison: string | null | undefined): RaisonDeFin {
  switch (raison) {
    case 'tool_use':
      return 'tool_calls'
    case 'max_tokens':
    case 'model_context_window_exceeded':
    case 'pause_turn':
      return 'length'
    case 'refusal':
      return 'content_filter'
    default:
      return 'stop'
  }
}

/** Gemini dit `STOP` meme quand il appelle un outil : il faut l'avoir vu. */
export function raisonGemini(raison: string | null | undefined, aAppeleUnOutil: boolean): RaisonDeFin {
  if (raison === 'MAX_TOKENS') return 'length'
  if (aAppeleUnOutil) return 'tool_calls'
  switch (raison) {
    case 'SAFETY':
    case 'RECITATION':
    case 'BLOCKLIST':
    case 'PROHIBITED_CONTENT':
    case 'SPII':
    case 'LANGUAGE':
      return 'content_filter'
    default:
      return 'stop'
  }
}

/**
 * Jetons de sortie que Google nous facture : la reponse ET la reflexion.
 *
 * `candidatesTokenCount` ne compte que la reponse. La reflexion, souvent plus
 * longue, etait payee par nous et jamais decomptee (31 decembre 2026).
 */
function sortieGemini(m: any): number | undefined {
  const n = [m?.candidatesTokenCount, m?.thoughtsTokenCount].filter((x) => typeof x === 'number')
  return n.length > 0 ? n.reduce((a, b) => a + b, 0) : undefined
}

/** Lit les evenements `data:` d'un flux SSE, lignes coupees comprises. */
function transformerSse(
  stream: ReadableStream<Uint8Array>,
  surEvenement: (event: any, envoyer: (objet: unknown) => void) => void,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  let buffer = ''

  const lire = (ligne: string, controller: TransformStreamDefaultController<Uint8Array>) => {
    // `: ping` et les lignes `event:` n'ont rien a dire au client.
    if (!ligne.startsWith('data:')) return
    const texte = ligne.slice(5).trim()
    if (!texte || texte === '[DONE]') return
    let event: any
    try {
      event = JSON.parse(texte)
    } catch {
      return
    }
    surEvenement(event, (objet) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(objet)}\n\n`)))
  }

  return stream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lignes = buffer.split('\n')
        buffer = lignes.pop() ?? ''
        for (const ligne of lignes) lire(ligne, controller)
      },
      flush(controller) {
        if (buffer) lire(buffer, controller)
      },
    }),
  )
}

function morceau(id: string, model: string, delta: any, finish: RaisonDeFin | null = null) {
  return {
    id,
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, delta, finish_reason: finish, logprobs: null }],
  }
}

// ── Anthropic ─────────────────────────────────────────────────────────────────

export function anthropicStreamToOpenAI(
  stream: ReadableStream<Uint8Array>,
  modelId: string,
  usage?: SseUsage,
): ReadableStream<Uint8Array> {
  const id = `chatcmpl-${Date.now()}`
  const blocVersOutil = new Map<number, number>()
  let prochainOutil = 0

  return transformerSse(stream, (event, envoyer) => {
    switch (event.type) {
      case 'message_start': {
        if (!usage) break
        // `input_tokens` chez Anthropic ne compte QUE le reste non mis en
        // cache. Le total d'entree est donc la somme des trois, et c'est ce
        // total que la facturation doit voir : sans ca, un prefixe
        // integralement relu afficherait une entree quasi nulle et la
        // remise serait appliquee deux fois.
        const u = event.message?.usage ?? {}
        const lus = u.cache_read_input_tokens ?? 0
        usage.inputTokens = (u.input_tokens ?? 0) + lus + (u.cache_creation_input_tokens ?? 0)
        usage.cachedInputTokens = lus
        if (typeof u.output_tokens === 'number') usage.outputTokens = u.output_tokens
        break
      }
      case 'content_block_start': {
        if (event.content_block?.type !== 'tool_use') break
        const index = prochainOutil++
        blocVersOutil.set(event.index, index)
        envoyer(
          morceau(id, modelId, {
            tool_calls: [
              {
                index,
                id: event.content_block.id,
                type: 'function',
                function: { name: event.content_block.name, arguments: '' },
              },
            ],
          }),
        )
        break
      }
      case 'content_block_delta': {
        const d = event.delta
        if (d?.type === 'text_delta') envoyer(morceau(id, modelId, { content: d.text }))
        else if (d?.type === 'input_json_delta') {
          const index = blocVersOutil.get(event.index)
          if (index !== undefined) {
            envoyer(morceau(id, modelId, { tool_calls: [{ index, function: { arguments: d.partial_json } }] }))
          }
        }
        break
      }
      case 'message_delta':
        if (usage && event.usage?.output_tokens != null) usage.outputTokens = event.usage.output_tokens
        if (event.delta?.stop_reason) envoyer(morceau(id, modelId, {}, raisonAnthropic(event.delta.stop_reason)))
        break
      case 'error':
        // Surcharge en plein flux : l'evenement etait ignore, et la reponse
        // passait pour terminee.
        envoyer({ error: { message: event.error?.message ?? 'Provider error', type: event.error?.type } })
        break
    }
  })
}

export function anthropicNonStreamingToOpenAI(json: any, modelId: string): any {
  const content: any[] = json.content ?? []
  const texte = content.filter((c) => c.type === 'text').map((c) => c.text).join('')
  const outils = content.filter((c) => c.type === 'tool_use')
  const message: any = { role: 'assistant', content: texte || null }
  if (outils.length > 0) {
    message.tool_calls = outils.map((tc) => ({
      id: tc.id,
      type: 'function',
      function: { name: tc.name, arguments: JSON.stringify(tc.input ?? {}) },
    }))
  }
  const u = json.usage ?? {}
  // Meme regle que dans le flux : on recompose le total d'entree, cache
  // compris, et on expose la part relue pour la facturation.
  const entree =
    (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
  return {
    id: json.id ?? `msg_${Date.now()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: modelId,
    choices: [{ index: 0, message, finish_reason: raisonAnthropic(json.stop_reason), logprobs: null }],
    usage: {
      prompt_tokens: entree,
      completion_tokens: u.output_tokens ?? 0,
      total_tokens: entree + (u.output_tokens ?? 0),
      prompt_cache_hit_tokens: u.cache_read_input_tokens ?? 0,
    },
  }
}

// ── Gemini ────────────────────────────────────────────────────────────────────

/**
 * Signature de remplacement documentee par Google.
 *
 * Les modeles Gemini 3 signent leurs appels d'outils et refusent (400) qu'on
 * les leur renvoie sans signature. Le format OpenAI n'a pas de place pour
 * elle, donc elle est perdue a l'aller-retour : TOUTE boucle d'agent sur
 * Gemini echouait au premier outil. Google prevoit cette valeur pour les
 * historiques qui n'ont pas la vraie.
 */
const SIGNATURE_DE_REMPLACEMENT = 'skip_thought_signature_validator'

/**
 * Traduit le contenu d'un message du format OpenAI vers celui de Gemini.
 *
 * Un `JSON.stringify` du contenu enverrait une capture d'ecran comme des
 * centaines de milliers de caracteres de base64, lus comme de la prose.
 */
function toGeminiParts(content: any): any[] {
  if (typeof content === 'string') return [{ text: content }]
  if (!Array.isArray(content)) return [{ text: String(content ?? '') }]
  const parts = content
    .map((p: any) => {
      if (p?.type === 'text') return { text: p.text ?? '' }
      if (p?.type !== 'image_url') return null
      const url = p.image_url?.url ?? p.image_url
      if (typeof url !== 'string') return null
      const m = url.match(/^data:([^;,]+);base64,(.*)$/)
      if (m) return { inlineData: { mimeType: m[1], data: m[2] } }
      if (/^https?:\/\//.test(url)) return { fileData: { mimeType: 'image/*', fileUri: url } }
      return null
    })
    .filter(Boolean)
  return parts.length > 0 ? parts : [{ text: '' }]
}

export function buildGeminiContents(
  messages: any[],
  // Vraies signatures gardees par le serveur (lib/memoire-raisonnement.ts),
  // par identifiant d'appel. A defaut, la valeur de contournement.
  signatures?: Map<string, string>,
): any[] {
  const result: any[] = []
  // Gemini relie une reponse a son appel par le NOM de la fonction. Le format
  // OpenAI ne donne que l'identifiant : on le retrouve dans l'appel.
  const nomParId = new Map<string, string>()
  let i = 0
  while (i < messages.length) {
    const msg = messages[i]
    if (msg.role === 'system') {
      i++
      continue
    }
    if (msg.role === 'tool') {
      const parts: any[] = []
      while (i < messages.length && messages[i].role === 'tool') {
        const m = messages[i++]
        parts.push({
          functionResponse: {
            name: nomParId.get(m.tool_call_id) ?? m.name ?? 'tool_result',
            response: { content: m.content ?? '' },
          },
        })
      }
      result.push({ role: 'user', parts })
      continue
    }
    if (msg.role === 'assistant' && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
      const parts: any[] = []
      if (msg.content) parts.push(...toGeminiParts(msg.content))
      msg.tool_calls.forEach((tc: any, rang: number) => {
        nomParId.set(tc.id, tc.function.name)
        let args: any = {}
        try {
          const lu = JSON.parse(tc.function.arguments)
          // Google n'accepte qu'un objet : `null` ou une liste bloquait la suite.
          if (lu && typeof lu === 'object' && !Array.isArray(lu)) args = lu
        } catch {
          /* arguments illisibles : objet vide */
        }
        parts.push({
          functionCall: { name: tc.function.name, args },
          // Seul le premier appel d'un tour est signe par Gemini.
          ...(rang === 0 ? { thoughtSignature: signatures?.get(tc.id) ?? SIGNATURE_DE_REMPLACEMENT } : {}),
        })
      })
      result.push({ role: 'model', parts })
      i++
      continue
    }
    result.push({ role: msg.role === 'assistant' ? 'model' : 'user', parts: toGeminiParts(msg.content) })
    i++
  }
  return result
}

/**
 * Reflexion et temperature, selon la generation du modele.
 *
 * Gemini 3 : un budget en jetons, sinon il peut tout depenser a reflechir et
 * s'arreter avant de repondre. Gemini 4 : `thinkingBudget` est abandonne et la
 * temperature ignoree ; on donne un niveau. `medium` est accepte par Carbon,
 * Neon et Hydrogen (documentation de Google, 31 decembre 2026).
 */
export function reglagesGemini(modele: string, maxSortie: number, temperature?: number): Record<string, unknown> {
  if (/^gemini-4-/.test(modele)) return { thinkingConfig: { thinkingLevel: 'medium' } }
  return {
    temperature: temperature ?? 0.7,
    thinkingConfig: { thinkingBudget: Math.floor(maxSortie / 4) },
  }
}

const appelGemini = (part: any, index: number) => ({
  id: `call_g${Date.now()}_${index}`,
  type: 'function',
  function: { name: part.functionCall.name, arguments: JSON.stringify(part.functionCall.args ?? {}) },
})

export function geminiStreamToOpenAI(
  stream: ReadableStream<Uint8Array>,
  modelId: string,
  usage?: SseUsage,
  // Recoit la signature de reflexion du premier appel d'outil, pour qu'on
  // la rende a Gemini a l'etape suivante.
  surSignature?: (idAppel: string, signature: string) => void,
): ReadableStream<Uint8Array> {
  const id = `chatcmpl-g${Date.now()}`
  let outils = 0

  return transformerSse(stream, (event, envoyer) => {
    if (event.error) {
      envoyer({ error: { message: event.error.message ?? 'Provider error', type: event.error.status } })
      return
    }
    if (usage && event.usageMetadata) {
      // Google ne facture pas separement la mise en cache implicite : le
      // prefixe retrouve apparait dans `cachedContentTokenCount`, deja
      // compris dans `promptTokenCount`.
      const m = event.usageMetadata
      if (typeof m.promptTokenCount === 'number') usage.inputTokens = m.promptTokenCount
      if (typeof m.cachedContentTokenCount === 'number') usage.cachedInputTokens = m.cachedContentTokenCount
      usage.outputTokens = sortieGemini(m) ?? usage.outputTokens
    }
    if (event.promptFeedback?.blockReason) {
      envoyer(morceau(id, modelId, {}, 'content_filter'))
      return
    }
    const candidate = event.candidates?.[0]
    if (!candidate) return
    for (const part of candidate.content?.parts ?? []) {
      // Les pensees du modele ne sont pas sa reponse.
      if (part.functionCall) {
        const index = outils++
        const appel = appelGemini(part, index)
        if (part.thoughtSignature && surSignature) surSignature(appel.id, part.thoughtSignature)
        envoyer(morceau(id, modelId, { tool_calls: [{ index, ...appel }] }))
      } else if (part.text && !part.thought) {
        envoyer(morceau(id, modelId, { content: part.text }))
      }
    }
    if (candidate.finishReason) {
      envoyer(morceau(id, modelId, {}, raisonGemini(candidate.finishReason, outils > 0)))
    }
  })
}

export function geminiNonStreamingToOpenAI(
  json: any,
  modelId: string,
  surSignature?: (idAppel: string, signature: string) => void,
): any {
  const candidate = json.candidates?.[0]
  const parts: any[] = candidate?.content?.parts ?? []
  const texte = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('')
  const appels = parts.filter((p) => p.functionCall)
  const outils = appels.map(appelGemini)
  appels.forEach((p, i) => {
    if (p.thoughtSignature && surSignature) surSignature(outils[i].id, p.thoughtSignature)
  })
  const message: any = { role: 'assistant', content: texte || null }
  if (outils.length > 0) message.tool_calls = outils
  return {
    id: `chatcmpl-g${Date.now()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: modelId,
    choices: [
      { index: 0, message, finish_reason: raisonGemini(candidate?.finishReason, outils.length > 0), logprobs: null },
    ],
    usage: {
      prompt_tokens: json.usageMetadata?.promptTokenCount ?? 0,
      completion_tokens: sortieGemini(json.usageMetadata) ?? 0,
      total_tokens: json.usageMetadata?.totalTokenCount ?? 0,
      prompt_cache_hit_tokens: json.usageMetadata?.cachedContentTokenCount ?? 0,
    },
  }
}
