/**
 * @file Un flux qui ne meurt pas en silence.
 *
 * Les passerelles etudiees (LiteLLM, Portkey, New API, CLIProxyAPI)
 * separent toutes deux moments, que nous confondions :
 *
 *  - AVANT le premier mot, rien n'est engage : une erreur peut encore etre
 *    rattrapee par un autre modele. Or un fournisseur surcharge repond
 *    souvent « 200 », puis envoie l'erreur dans le flux (`amorcer`).
 *  - APRES, on ne peut plus changer de reponse en cachette, mais on peut dire
 *    la verite. L'extension reprend d'elle-meme une reponse marquee `length` :
 *    on annonce donc ainsi toute interruption, et la suite arrive au lieu
 *    d'un texte coupe (`terminerProprement`).
 */

/** Silence total du fournisseur avant de passer au suivant. */
const ATTENTE_PREMIER_OCTET = 60_000
/** Une fois qu'il a donne signe de vie, on n'attend pas plus pour s'engager. */
const ATTENTE_PREMIER_MOT = 8_000
/** Silence en plein flux au-dela duquel la connexion est tenue pour morte. */
const SILENCE_MAX = 90_000
/** Battement envoye au client pour que rien, en chemin, ne ferme la connexion. */
const BATTEMENT = 15_000

const DELAI = Symbol('delai')
function delai(ms: number): { promesse: Promise<typeof DELAI>; annuler: () => void } {
  let t: ReturnType<typeof setTimeout>
  const promesse = new Promise<typeof DELAI>((r) => {
    t = setTimeout(() => r(DELAI), ms)
  })
  return { promesse, annuler: () => clearTimeout(t) }
}

function evenements(texte: string): any[] {
  const liste: any[] = []
  for (const ligne of texte.split('\n')) {
    if (!ligne.startsWith('data:')) continue
    try {
      liste.push(JSON.parse(ligne.slice(5).trim()))
    } catch {
      /* [DONE], ou ligne encore incomplete */
    }
  }
  return liste
}

/** Les evenements de service ne sont pas un debut de reponse. */
const SERVICE = new Set(['message_start', 'ping', 'content_block_start'])
function estUnDebutDeReponse(e: any): boolean {
  if (e.type) return !SERVICE.has(e.type) || e.content_block?.type === 'tool_use'
  if (e.candidates) return true
  const c = e.choices?.[0]
  if (!c) return false
  const d = c.delta ?? {}
  return !!(c.finish_reason || d.content || d.tool_calls || d.reasoning || d.reasoning_content)
}

const STATUT_PAR_TYPE: Record<string, number> = {
  overloaded_error: 529,
  rate_limit_error: 429,
  RESOURCE_EXHAUSTED: 429,
  invalid_request_error: 400,
  authentication_error: 401,
}
function statutDe(erreur: any): number {
  const code = Number(erreur?.code)
  if (code >= 400 && code < 600) return code
  return STATUT_PAR_TYPE[erreur?.type] ?? STATUT_PAR_TYPE[erreur?.status] ?? 502
}

/**
 * Attend le vrai debut de la reponse. Si le flux s'ouvre sur une erreur, ou
 * ne s'ouvre pas, rend un echec ordinaire : la boucle de repli essaie alors
 * un autre modele, et l'utilisateur ne voit rien.
 */
export async function amorcer(
  reponse: Response,
  { premierOctet = ATTENTE_PREMIER_OCTET, premierMot = ATTENTE_PREMIER_MOT } = {},
): Promise<Response> {
  if (!reponse.ok || !reponse.body) return reponse
  const lecteur = reponse.body.getReader()
  const decoder = new TextDecoder()
  const recus: Uint8Array[] = []
  let texte = ''
  let echeance = Date.now() + premierOctet
  let enAttente: Promise<ReadableStreamReadResult<Uint8Array>> | null = null
  let fini = false

  const echec = (status: number, message: string) => {
    void lecteur.cancel().catch(() => {})
    return new Response(JSON.stringify({ error: { message } }), { status })
  }

  while (true) {
    enAttente ??= lecteur.read()
    const d = delai(Math.max(0, echeance - Date.now()))
    let lu: ReadableStreamReadResult<Uint8Array> | typeof DELAI
    try {
      lu = await Promise.race([enAttente, d.promesse])
    } catch (e) {
      return echec(502, e instanceof Error ? e.message : 'connection lost')
    } finally {
      d.annuler()
    }
    if (lu === DELAI) {
      if (recus.length === 0) return echec(504, 'The provider did not start answering in time')
      break
    }
    enAttente = null
    if (lu.done) {
      fini = true
      if (recus.length === 0) return echec(502, 'The provider returned an empty response')
      break
    }
    if (recus.length === 0) echeance = Date.now() + premierMot
    recus.push(lu.value)
    texte += decoder.decode(lu.value, { stream: true })
    const vus = evenements(texte)
    const erreur = vus.find((e) => e.error)?.error
    if (erreur) return echec(statutDe(erreur), erreur.message ?? 'Provider error')
    if (vus.some(estUnDebutDeReponse)) break
  }

  const corps = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const deja = recus.shift()
      if (deja) return controller.enqueue(deja)
      if (fini) return controller.close()
      const lu = await (enAttente ?? lecteur.read())
      enAttente = null
      if (lu.done) controller.close()
      else controller.enqueue(lu.value)
    },
    cancel: (raison) => lecteur.cancel(raison),
  })
  return new Response(corps, { status: reponse.status, headers: reponse.headers })
}

export interface Fin {
  /** `fini` : raison de fin recue. `interrompu` : nous l'avons ecrite. `parti` : le client a ferme. */
  issue: 'fini' | 'interrompu' | 'parti'
  detail?: string
}

/**
 * Enveloppe un flux au format OpenAI : battements pendant les silences, et une
 * fin explicite quoi qu'il arrive au fournisseur.
 *
 * `avantLe` est l'heure a laquelle l'hebergeur coupera la fonction. On rend la
 * main juste avant, proprement : une reponse de plus de cinq minutes continue
 * dans une nouvelle requete au lieu d'etre sectionnee.
 */
export function terminerProprement(
  source: ReadableStream<Uint8Array>,
  {
    modelId,
    avantLe,
    silenceMax = SILENCE_MAX,
    battement = BATTEMENT,
    surFin,
  }: {
    modelId: string
    avantLe: number
    silenceMax?: number
    battement?: number
    surFin?: (fin: Fin) => void
  },
): ReadableStream<Uint8Array> {
  const lecteur = source.getReader()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  let reste = ''
  let aUneFin = false
  let clos = false
  let dernierOctet = Date.now()
  let enAttente: Promise<ReadableStreamReadResult<Uint8Array>> | null = null

  const conclure = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    detail?: string,
  ) => {
    if (clos) return
    clos = true
    if (!aUneFin) {
      const fin = {
        id: `chatcmpl-fin-${Date.now()}`,
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: modelId,
        choices: [{ index: 0, delta: {}, finish_reason: 'length', logprobs: null }],
      }
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(fin)}\n\n`))
    }
    controller.enqueue(encoder.encode('data: [DONE]\n\n'))
    controller.close()
    surFin?.({ issue: aUneFin ? 'fini' : 'interrompu', detail })
  }

  /** Relaie les lignes completes ; rend le detail d'une erreur rencontree. */
  const relayer = (
    texte: string,
    controller: ReadableStreamDefaultController<Uint8Array>,
  ): string | undefined => {
    const gardees: string[] = []
    let erreur: string | undefined
    for (const ligne of texte.split('\n')) {
      if (ligne.startsWith('data:')) {
        const charge = ligne.slice(5).trim()
        // `[DONE]` est ecrit une seule fois, par `conclure`.
        if (charge === '[DONE]') continue
        try {
          const json = JSON.parse(charge)
          if (json.error) {
            erreur = json.error.message ?? 'Provider error'
            break
          }
          if (json.choices?.[0]?.finish_reason) aUneFin = true
        } catch {
          /* pas du JSON : relaye tel quel */
        }
      }
      gardees.push(ligne)
    }
    // Les lignes vides comptent : elles separent deux evenements.
    if (gardees.length > 0) controller.enqueue(encoder.encode(gardees.join('\n') + '\n'))
    return erreur
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      // On boucle jusqu'a avoir produit quelque chose : `pull` n'est rappele
      // qu'apres un envoi.
      while (!clos) {
        const restant = avantLe - Date.now()
        if (restant <= 0) {
          void lecteur.cancel().catch(() => {})
          return conclure(controller, 'duree maximale')
        }
        enAttente ??= lecteur.read()
        const d = delai(Math.min(battement, restant))
        let lu: ReadableStreamReadResult<Uint8Array> | typeof DELAI
        try {
          lu = await Promise.race([enAttente, d.promesse])
        } catch (e) {
          return conclure(controller, e instanceof Error ? e.message : 'connexion perdue')
        } finally {
          d.annuler()
        }
        if (clos) return
        if (lu === DELAI) {
          if (Date.now() - dernierOctet >= silenceMax) {
            void lecteur.cancel().catch(() => {})
            return conclure(controller, 'silence du fournisseur')
          }
          controller.enqueue(encoder.encode(': keepalive\n\n'))
          return
        }
        enAttente = null
        dernierOctet = Date.now()
        if (lu.done) {
          const erreur = reste ? relayer(reste, controller) : undefined
          return conclure(controller, erreur ?? (aUneFin ? undefined : 'flux ferme sans raison de fin'))
        }
        reste += decoder.decode(lu.value, { stream: true })
        const coupe = reste.lastIndexOf('\n')
        if (coupe === -1) continue
        const complet = reste.slice(0, coupe)
        reste = reste.slice(coupe + 1)
        const erreur = relayer(complet, controller)
        if (erreur !== undefined) {
          void lecteur.cancel().catch(() => {})
          return conclure(controller, erreur)
        }
        return
      }
    },
    async cancel(raison) {
      clos = true
      surFin?.({ issue: 'parti' })
      await lecteur.cancel(raison).catch(() => {})
    },
  })
}
