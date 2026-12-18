import { cacheGetMany, cacheSetMany } from '@/lib/upstash-cache'

/**
 * La reflexion d'un modele, gardee d'une etape d'agent a la suivante.
 *
 * Nos clients (extension, CLI, y compris les versions deja installees)
 * renvoient l'historique au format OpenAI, sans la reflexion du modele. Or
 * chaque fournisseur en a besoin sous sa propre forme :
 *
 * - DeepSeek (V4.1 Flash) refuse (400) un tour d'outils en mode reflexion si
 *   le `reasoning_content` des etapes precedentes manque : on coupait donc sa
 *   reflexion des qu'il y avait des outils, et il explorait sans se decider
 *   (banc Nexora_site, 18 decembre 2026) ;
 * - Gemini 3 signe ses appels d'outils (`thoughtSignature`) ; sans la vraie
 *   signature, on envoyait une valeur de contournement et il perdait le fil
 *   de sa reflexion a chaque etape ;
 * - les modeles servis par OpenRouter (GLM, MiniMax, GPT-OSS) reprennent leur
 *   reflexion si on leur rend `reasoning_details`.
 *
 * Le serveur garde donc lui-meme la reflexion de chaque reponse qui appelle
 * un outil, rangee sous l'identifiant de cet appel, et la remet dans
 * l'historique a la requete suivante. Rien a changer cote client.
 */
export interface Raisonnement {
  /** Texte de la reflexion (`reasoning_content` de DeepSeek, `reasoning` d'OpenRouter). */
  texte?: string
  /** Blocs `reasoning_details` d'OpenRouter, fusionnes par index. */
  details?: any[]
  /** Signature de Gemini sur son premier appel d'outil. */
  signature?: string
}

/** Assez pour une longue session d'agent ; au-dela, la conversation a change. */
const DUREE_S = 6 * 3600
const cle = (userId: string, idAppel: string) => `raison:${userId}:${idAppel}`

/** Fusionne des morceaux de `reasoning_details` diffuses en flux. */
export function fusionnerDetails(blocs: any[], morceaux: any[]): any[] {
  for (const m of morceaux) {
    if (!m || typeof m !== 'object') continue
    const index = typeof m.index === 'number' ? m.index : blocs.length
    const existant = blocs.find((b) => b.index === index)
    if (!existant) {
      blocs.push({ ...m, index })
      continue
    }
    for (const champ of ['text', 'summary', 'data'] as const) {
      if (typeof m[champ] === 'string') existant[champ] = (existant[champ] ?? '') + m[champ]
    }
    for (const [k, v] of Object.entries(m)) {
      if (!['text', 'summary', 'data', 'index'].includes(k) && v !== undefined && v !== null) existant[k] = v
    }
  }
  return blocs
}

/** Ce qu'une reponse (morceau de flux ou message complet) apporte. */
function lireMorceau(
  r: Raisonnement,
  ids: string[],
  source: { reasoning_content?: unknown; reasoning?: unknown; reasoning_details?: unknown; tool_calls?: unknown },
) {
  const texte = typeof source.reasoning_content === 'string'
    ? source.reasoning_content
    : typeof source.reasoning === 'string'
      ? source.reasoning
      : ''
  if (texte) r.texte = (r.texte ?? '') + texte
  if (Array.isArray(source.reasoning_details) && source.reasoning_details.length) {
    r.details = fusionnerDetails(r.details ?? [], source.reasoning_details)
  }
  if (Array.isArray(source.tool_calls)) {
    for (const tc of source.tool_calls) {
      if (typeof tc?.id === 'string' && tc.id && !ids.includes(tc.id)) ids.push(tc.id)
    }
  }
}

const aDuContenu = (r: Raisonnement) => !!(r.texte || r.details?.length || r.signature)

/**
 * Laisse passer le flux tel quel, et note au passage la reflexion et les
 * appels d'outils. `surFin` est appele une fois le flux termine.
 */
export function capterRaisonnement(
  flux: ReadableStream<Uint8Array>,
  surFin: (r: Raisonnement, ids: string[]) => void,
  signatureGemini?: () => { id: string; signature: string } | null,
): ReadableStream<Uint8Array> {
  const decodeur = new TextDecoder()
  const r: Raisonnement = {}
  const ids: string[] = []
  let reste = ''
  const lire = (texte: string) => {
    const lignes = (reste + texte).split('\n')
    reste = lignes.pop() ?? ''
    for (const l of lignes) {
      const t = l.trim()
      if (!t.startsWith('data:')) continue
      const charge = t.slice(5).trim()
      if (!charge || charge === '[DONE]') continue
      try {
        const delta = JSON.parse(charge)?.choices?.[0]?.delta
        if (delta) lireMorceau(r, ids, delta)
      } catch {
        /* ligne illisible : ignoree, le flux passe quand meme */
      }
    }
  }
  return flux.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(morceau, controleur) {
        controleur.enqueue(morceau)
        try {
          lire(decodeur.decode(morceau, { stream: true }))
        } catch {
          /* la capture ne doit jamais casser la reponse */
        }
      },
      flush() {
        try {
          lire('\n')
          const g = signatureGemini?.()
          if (g && ids.includes(g.id)) r.signature = g.signature
          if (ids.length && aDuContenu(r)) surFin(r, ids)
        } catch {
          /* idem */
        }
      },
    }),
  )
}

/** Meme chose pour une reponse non diffusee (format OpenAI). */
export function lireReponseComplete(json: any): { r: Raisonnement; ids: string[] } {
  const r: Raisonnement = {}
  const ids: string[] = []
  const message = json?.choices?.[0]?.message
  if (message) lireMorceau(r, ids, message)
  return { r, ids }
}

/**
 * Range la reflexion sous CHAQUE appel d'outil de la reponse : le client
 * peut renvoyer l'historique avec n'importe lequel en premier.
 */
export async function memoriser(userId: string, r: Raisonnement, ids: string[]): Promise<void> {
  if (!userId || !ids.length || !aDuContenu(r)) return
  await cacheSetMany(ids.map((id) => [cle(userId, id), r] as const), DUREE_S)
}

/** Les etapes d'agent de l'historique : un message assistant qui appelle des outils. */
function etapes(messages: any[]): { position: number; ids: string[] }[] {
  const res: { position: number; ids: string[] }[] = []
  messages.forEach((m, position) => {
    if (m?.role !== 'assistant' || !Array.isArray(m.tool_calls) || !m.tool_calls.length) return
    const ids = m.tool_calls.map((tc: any) => tc?.id).filter((id: unknown) => typeof id === 'string' && id)
    if (ids.length) res.push({ position, ids })
  })
  return res
}

export interface Raisonnements {
  /** Reflexion retrouvee pour chaque position de message. */
  parPosition: Map<number, Raisonnement>
  /** Signature Gemini par identifiant d'appel d'outil. */
  signatures: Map<string, string>
  /**
   * Toutes les etapes d'agent depuis le dernier message de l'utilisateur
   * ont-elles leur reflexion ? C'est la condition de DeepSeek pour reflechir
   * sans 400.
   */
  tourComplet: boolean
}

/** Une seule lecture du cache pour tout l'historique. */
export async function retrouver(userId: string, messages: any[]): Promise<Raisonnements> {
  const parPosition = new Map<number, Raisonnement>()
  const signatures = new Map<string, string>()
  const liste = etapes(messages)
  const dernierUtilisateur = messages.map((m) => m?.role).lastIndexOf('user')
  if (!userId || !liste.length) return { parPosition, signatures, tourComplet: true }

  const trouves = await cacheGetMany<Raisonnement>(liste.map((e) => cle(userId, e.ids[0])))
  liste.forEach((e, i) => {
    const r = trouves?.[i]
    if (!r) return
    parPosition.set(e.position, r)
    if (r.signature) signatures.set(e.ids[0], r.signature)
  })
  const tourComplet = liste
    .filter((e) => e.position > dernierUtilisateur)
    .every((e) => !!parPosition.get(e.position)?.texte)
  return { parPosition, signatures, tourComplet }
}

/**
 * Remet la reflexion dans l'historique, sous la forme que le fournisseur
 * attend. Gemini passe par `signatures`, lu par buildGeminiContents.
 */
export function reinjecter(messages: any[], trouves: Raisonnements, provider: string): any[] {
  if (!trouves.parPosition.size) return messages
  const fournisseur = provider.toLowerCase()
  if (fournisseur !== 'deepseek' && fournisseur !== 'openrouter') return messages
  return messages.map((m, position) => {
    const r = trouves.parPosition.get(position)
    if (!r) return m
    if (fournisseur === 'deepseek') return r.texte ? { ...m, reasoning_content: r.texte } : m
    return r.details?.length ? { ...m, reasoning_details: r.details } : m
  })
}
