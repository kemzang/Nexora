/**
 * Repli de l'autocompletion quand DeepSeek ne repond pas.
 *
 * L'autocompletion (FIM) n'avait qu'un fournisseur : DeepSeek, en
 * « fill-in-the-middle » natif. Le 24 decembre 2026, son compte etait vide :
 * chaque frappe recevait un 402, chez TOUS les utilisateurs, et la route ne
 * savait rien faire d'autre que renvoyer l'erreur. Le chat, lui, avait ses
 * replis.
 *
 * OpenRouter n'offre pas de vrai FIM : sa route /completions transforme la
 * requete en conversation, et le modele repond « Here's the completed
 * function… ». On passe donc par le chat, avec une consigne stricte, et on
 * nettoie la reponse. Codestral (Mistral) y repond juste en ~1 s, mesure le
 * 24 decembre ; gpt-oss et GLM Flash etaient deux a trois fois plus lents.
 *
 * Disjoncteur : apres un refus de DeepSeek pour credit, cle ou panne, on
 * passe directement par le repli pendant PAUSE_MS, plutot que de payer
 * l'echec (1,5 a 5 s mesures) a chaque frappe. Il vit le temps d'une
 * instance de la fonction ; une instance neuve reessaie DeepSeek une fois.
 */

export const MODELE_DE_REPLI = 'mistralai/codestral-2508'
const PAUSE_MS = 5 * 60_000
const PREFIXE_MAX = 4_000
const SUFFIXE_MAX = 2_000

let deepseekEnPauseJusqua = 0

export function deepseekEnPause(maintenant = Date.now()): boolean {
  return maintenant < deepseekEnPauseJusqua
}

/** Faut-il basculer sur le repli apres cette reponse de DeepSeek ? */
export function statutDeBascule(statut: number): boolean {
  return statut === 401 || statut === 402 || statut === 403 || statut === 429 || statut >= 500
}

export function mettreDeepseekEnPause(maintenant = Date.now()): void {
  deepseekEnPauseJusqua = maintenant + PAUSE_MS
}

/** Pour les tests. */
export function reinitialiserPause(): void {
  deepseekEnPauseJusqua = 0
}

const CONSIGNE =
  'You complete code. Output ONLY the exact text that goes at <CURSOR>, nothing else: ' +
  'no explanation, no code fences, no repetition of the text before or after the cursor. ' +
  'If nothing should be inserted, output nothing.'

/**
 * Nettoie la reponse du modele : balises ```, repetition de la fin du
 * prefixe ou du debut du suffixe, sequences d'arret.
 */
export function nettoyerInsertion(
  texte: string,
  prefixe: string,
  suffixe: string,
  stop: string[] = [],
): string {
  let t = texte.replace(/\r\n/g, '\n')
  const bloc = t.match(/^\s*```[\w.+#-]*\n([\s\S]*?)\n?```\s*$/)
  if (bloc) t = bloc[1]
  t = t.replace(/<CURSOR>/g, '')

  // Le modele recopie parfois la ligne en cours avant d'inserer.
  const ligne = prefixe.slice(prefixe.lastIndexOf('\n') + 1)
  if (ligne.trim() && t.startsWith(ligne)) t = t.slice(ligne.length)

  // ...ou le debut de ce qui suit le curseur.
  // Un morceau d'au moins 3 caracteres, ou une ligne entiere (« \n} »).
  for (let n = Math.min(suffixe.length, t.length); n >= 1; n--) {
    const morceau = suffixe.slice(0, n)
    if (morceau.trim() && t.endsWith(morceau) && (n >= 3 || morceau.startsWith('\n'))) {
      t = t.slice(0, t.length - n)
      break
    }
  }

  for (const s of stop) {
    if (!s) continue
    const i = t.indexOf(s)
    if (i >= 0) t = t.slice(0, i)
  }
  return t.replace(/\s+$/, (fin) => (suffixe.startsWith('\n') ? '' : fin))
}

export async function completerParLeChat(params: {
  prompt: string
  suffix?: string
  max_tokens: number
  stop?: string[]
  apiKey: string
  signal?: AbortSignal
}): Promise<string> {
  const prefixe = params.prompt.slice(-PREFIXE_MAX)
  const suffixe = String(params.suffix ?? '').slice(0, SUFFIXE_MAX)
  const reponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: MODELE_DE_REPLI,
      messages: [
        { role: 'system', content: CONSIGNE },
        { role: 'user', content: `${prefixe}<CURSOR>${suffixe}` },
      ],
      max_tokens: Math.min(params.max_tokens, 256),
      temperature: 0,
      provider: { sort: 'latency' },
    }),
    signal: params.signal,
  })
  if (!reponse.ok) {
    throw new Error(`repli ${reponse.status}: ${(await reponse.text()).slice(0, 200)}`)
  }
  const data = await reponse.json()
  const texte = String(data?.choices?.[0]?.message?.content ?? '')
  return nettoyerInsertion(texte, prefixe, suffixe, params.stop)
}

/**
 * Combien de temps laisser a DeepSeek pour ecrire son premier mot.
 *
 * Il repond « 200 » tout de suite, puis fait parfois patienter la demande en
 * n'envoyant que des lignes vides : le 29 decembre 2026, 21,6 s chez un
 * utilisateur, alors que l'en-tete Server-Timing annoncait 294 ms. En temps
 * normal le premier mot arrive en moins d'une seconde.
 */
export const DELAI_PREMIER_MOT = 2_500

/**
 * Attend la premiere ligne `data:` du flux et rend un flux complet, premiers
 * octets compris. Rend `null`, flux ferme, si rien d'utile n'arrive a temps.
 */
export async function attendrePremierMot(
  corps: ReadableStream<Uint8Array<ArrayBuffer>>,
  delai = DELAI_PREMIER_MOT,
): Promise<ReadableStream<Uint8Array<ArrayBuffer>> | null> {
  const lecteur = corps.getReader()
  const decodeur = new TextDecoder()
  const recus: Uint8Array<ArrayBuffer>[] = []
  let texte = ''
  let fini = false
  let minuteur: ReturnType<typeof setTimeout> | undefined
  const tropTard = new Promise<'tard'>((ok) => {
    minuteur = setTimeout(() => ok('tard'), delai)
  })
  try {
    while (!fini && !/^data:/m.test(texte)) {
      const lu = await Promise.race([lecteur.read(), tropTard])
      if (lu === 'tard') {
        lecteur.cancel().catch(() => {})
        return null
      }
      if (lu.done) fini = true
      else {
        recus.push(lu.value)
        texte += decodeur.decode(lu.value, { stream: true })
      }
    }
  } catch {
    return null
  } finally {
    clearTimeout(minuteur)
  }
  return new ReadableStream({
    start(c) {
      recus.forEach((r) => c.enqueue(r))
      if (fini) c.close()
    },
    async pull(c) {
      try {
        const { done, value } = await lecteur.read()
        if (done) c.close()
        else c.enqueue(value)
      } catch (e) {
        c.error(e)
      }
    },
    cancel: (raison) => lecteur.cancel(raison),
  })
}

/** La reponse au format /completions d'OpenAI, en flux ou en une fois. */
export function reponseCompletions(texte: string, enFlux: boolean, modele: string): Response {
  const id = `cmpl-repli-${Date.now().toString(36)}`
  const choix = (t: string, fin: string | null) => ({
    id,
    object: 'text_completion',
    model: modele,
    choices: [{ index: 0, text: t, finish_reason: fin }],
  })
  if (!enFlux) {
    return Response.json(choix(texte, 'stop'))
  }
  const corps =
    (texte ? `data: ${JSON.stringify(choix(texte, null))}\n\n` : '') +
    `data: ${JSON.stringify(choix('', 'stop'))}\n\n` +
    'data: [DONE]\n\n'
  return new Response(corps, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    },
  })
}
