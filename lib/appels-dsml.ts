/**
 * @file Les appels d'outils que DeepSeek ecrit en texte.
 *
 * DeepSeek demande un outil avec un balisage interne (`<｜｜DSML｜｜ calls>…`),
 * que son API traduit normalement en `tool_calls`. Quand la requete ne porte
 * aucun outil, elle ne traduit rien : le balisage arrive dans le texte, et
 * l'utilisateur le voit a la place d'une reponse.
 *
 * Vu le 12 decembre 2026 : une conversation commencee en mode Agent, puis
 * passee en mode Chat. L'historique montre des lectures de fichiers, le
 * modele continue sur sa lancee. Reproduit 3 fois sur 3 ; `tool_choice:
 * "none"` n'y change rien ; le dire au modele ramene a 0 sur 3.
 *
 * Deux protections, donc : prevenir le modele, et ne jamais laisser passer le
 * balisage s'il sort quand meme.
 */

export const NOTE_SANS_OUTILS =
  'Tools are no longer available in this conversation. Earlier tool calls were made in another mode. ' +
  'Do not call tools or write tool-call markup: answer directly in plain text from what is already in the conversation.'

/**
 * Previent le modele quand l'historique contient des appels d'outils alors
 * que la requete n'en propose aucun. Sinon, rend la liste telle quelle.
 *
 * La note va a la fin du message systeme, toujours identique, pour ne pas
 * casser le cache du fournisseur d'un tour a l'autre.
 */
export function prevenirSansOutils(messages: any[], avecOutils: boolean): any[] {
  if (avecOutils) return messages
  const aUtiliseDesOutils = messages.some(
    (m) => m?.role === 'tool' || (Array.isArray(m?.tool_calls) && m.tool_calls.length > 0),
  )
  if (!aUtiliseDesOutils) return messages

  const i = messages.findIndex((m) => m?.role === 'system')
  if (i === -1) return [{ role: 'system', content: NOTE_SANS_OUTILS }, ...messages]
  const copie = [...messages]
  const contenu = copie[i].content
  copie[i] = {
    ...copie[i],
    content: Array.isArray(contenu)
      ? [...contenu, { type: 'text', text: NOTE_SANS_OUTILS }]
      : `${contenu ?? ''}\n\n${NOTE_SANS_OUTILS}`,
  }
  return copie
}

/**
 * Deux balisages : celui de DeepSeek, et `<tool_call>nom<arg_key>…` (GLM, et
 * d'autres modeles servis par OpenRouter quand l'hebergeur ne le traduit
 * pas). Vu le 18 decembre 2026 : un repli de Claude Sonnet a ecrit un
 * create_new_file entier en texte ; l'editeur l'a affiche et rien n'a ete cree.
 */
const OUVERTURE = /<｜+DSML｜+|<tool_call>/
/** Debut possible d'une balise, coupee par la fin du morceau reseau. */
const OUVERTURE_PARTIELLE =
  /<(?:｜+(?:D(?:S(?:M(?:L｜*)?)?)?)?|t(?:o(?:o(?:l(?:_(?:c(?:a(?:l(?:l)?)?)?)?)?)?)?)?)?$/

type Appel = { name: string; arguments: string }

/**
 * Lit les appels d'un bloc. `null` si le bloc est incomplet, suivi de texte,
 * ou vise un outil que la requete ne propose pas : mieux vaut ne rien
 * executer que d'executer a moitie.
 */
export function lireAppels(bloc: string, outils: Set<string>, types?: TypesOutils): Appel[] | null {
  if (bloc.trimStart().startsWith('<tool_call>')) return lireAppelsXml(bloc, outils, types)
  const simple = bloc.replace(/(<\/?)｜+DSML｜+\s*/g, '$1§')
  const entier = /^<§(\w*calls)>([\s\S]*)<\/§\1>\s*$/.exec(simple.trim())
  if (!entier) return null

  const appels: Appel[] = []
  const reste = entier[2].replace(
    /<§invoke name="([^"]+)">([\s\S]*?)<\/§invoke>/g,
    (_, name: string, corps: string) => {
      const args: Record<string, unknown> = {}
      const param = /<§parameter name="([^"]+)"(?: string="(true|false)")?>([\s\S]*?)<\/§parameter>/g
      for (const [, cle, texte, valeur] of corps.matchAll(param)) {
        if (texte === 'false') {
          try {
            args[cle] = JSON.parse(valeur)
            continue
          } catch {
            // Pas du JSON : on garde le texte.
          }
        }
        args[cle] = valeur
      }
      appels.push({ name, arguments: JSON.stringify(args) })
      return ''
    },
  )
  if (reste.trim() || appels.length === 0) return null
  return appels.every((a) => outils.has(a.name)) ? appels : null
}

/** Type JSON de chaque parametre, par outil : `{ read_file: { filepath: 'string' } }`. */
export type TypesOutils = Map<string, Record<string, string | undefined>>

/** Les types declares par la requete, pour relire les valeurs du balisage XML. */
export function typesDesOutils(tools: any[] | undefined): TypesOutils {
  const types: TypesOutils = new Map()
  for (const t of tools ?? []) {
    const nom = t?.function?.name
    if (!nom) continue
    const props = t.function.parameters?.properties ?? {}
    types.set(nom, Object.fromEntries(Object.entries(props).map(([k, v]: [string, any]) => [k, v?.type])))
  }
  return types
}

/**
 * `<tool_call>nom<arg_key>cle</arg_key><arg_value>valeur</arg_value>…</tool_call>`,
 * un ou plusieurs a la suite. Une valeur reste du texte si le parametre est
 * declare `string` (ou inconnu) : le contenu d'un fichier ne doit jamais
 * devenir un nombre. Sinon on tente le JSON.
 */
function lireAppelsXml(bloc: string, outils: Set<string>, types?: TypesOutils): Appel[] | null {
  const appels: Appel[] = []
  const reste = bloc.replace(/<tool_call>([\s\S]*?)<\/tool_call>/g, (_, corps: string) => {
    // Variante JSON (Qwen, Hermes…) : <tool_call>{"name": …, "arguments": {…}}</tool_call>
    if (corps.trim().startsWith('{')) {
      try {
        const j = JSON.parse(corps)
        const args = typeof j.arguments === 'string' ? j.arguments : JSON.stringify(j.arguments ?? {})
        appels.push({ name: typeof j.name === 'string' ? j.name : '', arguments: args })
      } catch {
        appels.push({ name: '', arguments: '' })
      }
      return ''
    }
    const debut = corps.search(/<arg_key>|$/)
    const name = corps.slice(0, debut).trim()
    const args: Record<string, unknown> = {}
    const paire = /<arg_key>([\s\S]*?)<\/arg_key>\s*<arg_value>([\s\S]*?)<\/arg_value>/g
    for (const m of corps.slice(debut).matchAll(paire)) {
      const cle = m[1].trim()
      const valeur = m[2]
      const type = types?.get(name)?.[cle]
      if (type && type !== 'string') {
        try {
          args[cle] = JSON.parse(valeur)
          continue
        } catch {
          // Pas du JSON : on garde le texte.
        }
      }
      args[cle] = valeur
    }
    // Un morceau du corps que l'on n'a pas su lire : on n'invente rien.
    const nonLu = corps.slice(debut).replace(paire, '')
    if (nonLu.trim() || !name) appels.push({ name: '', arguments: '' })
    else appels.push({ name, arguments: JSON.stringify(args) })
    return ''
  })
  if (reste.trim() || appels.length === 0) return null
  return appels.every((a) => a.name && outils.has(a.name)) ? appels : null
}

/** Francais ou anglais, d'apres le texte de la conversation. */
export function langueProbable(texte: string): 'fr' | 'en' {
  const t = texte.toLowerCase()
  const fr = (t.match(/[éèêàçùô]|\b(je|tu|vous|le|la|les|des|est|pour|avec|dans|une|pas|fichier)\b/g) ?? []).length
  const en = (t.match(/\b(the|you|is|are|for|with|this|that|file|please|and)\b/g) ?? []).length
  return fr > en ? 'fr' : 'en'
}

/**
 * Ce que l'on montre quand une action ecrite en texte ne peut pas etre
 * executee. Jamais le balisage, et un seul message, dans la langue de
 * l'utilisateur.
 */
export function messageDeRepli(avecOutils: boolean, langue: 'fr' | 'en'): string {
  if (avecOutils) {
    return langue === 'fr'
      ? "\n\nL'action n'a pas pu être lue jusqu'au bout (réponse coupée ou mal formée) : rien n'a été modifié. Demande-moi de reprendre, si possible par étapes plus petites."
      : '\n\nThis action could not be read to the end (cut off or malformed), so nothing was changed. Ask me to try again, ideally in smaller steps.'
  }
  return langue === 'fr'
    ? "J'ai voulu utiliser un outil, mais ce n'est pas possible ici. Passe en mode Agent pour que je lise tes fichiers, ou colle le code concerné dans le chat."
    : 'I tried to use a tool to answer, but it could not run here. Switch to Agent mode so I can read your files, or paste the relevant code in the chat.'
}

/**
 * Retire des anciens messages de l'assistant tout balisage d'appel ecrit en
 * texte. Sinon le modele suivant l'imite (vu le 18 decembre 2026 : apres une
 * premiere fuite, chaque tour suivant ecrivait ses actions en texte).
 */
export function effacerBalisageHistorique(messages: any[]): any[] {
  let change = false
  const sortie = messages.map((m) => {
    if (m?.role !== 'assistant' || typeof m.content !== 'string') return m
    const i = m.content.search(OUVERTURE)
    if (i === -1) return m
    change = true
    const avant = m.content.slice(0, i).trimEnd()
    return { ...m, content: avant || (m.tool_calls?.length ? null : '…') }
  })
  return change ? sortie : messages
}

const enToolCalls = (appels: Appel[]) =>
  appels.map((a, index) => ({
    index,
    id: `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
    type: 'function' as const,
    function: a,
  }))

/** Meme traitement pour une reponse recue d'un bloc. Modifie `json`. */
export function nettoyerReponse(
  json: any,
  outils: Set<string>,
  types?: TypesOutils,
  langue: 'fr' | 'en' = 'en',
): void {
  const choix = json?.choices?.[0]
  const texte = choix?.message?.content
  if (typeof texte !== 'string') return
  const m = OUVERTURE.exec(texte)
  if (!m) return
  const avant = texte.slice(0, m.index).trimEnd()
  const appels = lireAppels(texte.slice(m.index), outils, types)
  if (appels) {
    choix.message.content = avant || null
    choix.message.tool_calls = enToolCalls(appels).map(({ index: _, ...a }) => a)
    choix.finish_reason = 'tool_calls'
  } else {
    choix.message.content = outils.size > 0
      ? avant + messageDeRepli(true, langue)
      : avant || messageDeRepli(false, langue)
  }
}

/**
 * Filtre un flux SSE au format OpenAI.
 *
 * Tout passe sans attente, sauf a partir d'une balise : la suite est retenue
 * jusqu'a la fin, puis devient un vrai appel d'outil ou disparait.
 */
export function filtrerFlux(
  body: ReadableStream<Uint8Array>,
  outils: Set<string>,
  types?: TypesOutils,
  langue: 'fr' | 'en' = 'en',
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let tampon = ''
  let retenu = ''
  let dansBloc = false
  let aEcrit = false
  let dejaSignale = false
  let modele: any = null

  const ligne = (delta: any, finish: string | null = null) =>
    `data: ${JSON.stringify({
      id: modele?.id,
      object: 'chat.completion.chunk',
      created: modele?.created,
      model: modele?.model,
      choices: [{ index: 0, delta, finish_reason: finish }],
    })}\n\n`

  /** Solde ce qui est retenu. Rend les lignes a emettre et si un appel en sort. */
  const solder = (): { sortie: string; appel: boolean } => {
    const bloc = retenu
    const etaitBloc = dansBloc
    retenu = ''
    dansBloc = false
    if (!bloc) return { sortie: '', appel: false }
    if (!etaitBloc) return { sortie: ligne({ content: bloc }), appel: false }
    const appels = lireAppels(bloc, outils, types)
    if (appels) return { sortie: ligne({ tool_calls: enToolCalls(appels) }), appel: true }
    // En agent, on dit toujours que l'action n'a pas eu lieu ; en Chat, seulement
    // si rien d'autre n'a ete ecrit. Une seule fois par reponse.
    if (dejaSignale) return { sortie: '', appel: false }
    dejaSignale = true
    if (outils.size > 0) return { sortie: ligne({ content: messageDeRepli(true, langue) }), appel: false }
    return { sortie: aEcrit ? '' : ligne({ content: messageDeRepli(false, langue) }), appel: false }
  }

  const traiter = (brute: string): string => {
    const t = brute.trim()
    if (!t.startsWith('data:')) return brute + '\n'
    const charge = t.slice(5).trim()
    if (charge === '[DONE]') return solder().sortie + brute + '\n'
    let json: any
    try {
      json = JSON.parse(charge)
    } catch {
      return brute + '\n'
    }
    const choix = json?.choices?.[0]
    if (!choix) return brute + '\n'
    modele = json

    let modifie = false
    const texte = choix.delta?.content
    if (typeof texte === 'string' && texte) {
      const tout = retenu + texte
      if (dansBloc) {
        retenu = tout
        choix.delta.content = ''
        modifie = true
      } else {
        const m = OUVERTURE.exec(tout) ?? OUVERTURE_PARTIELLE.exec(tout)
        const libre = m ? tout.slice(0, m.index) : tout
        dansBloc = OUVERTURE.test(tout)
        retenu = m ? tout.slice(m.index) : ''
        if (libre.trim()) aEcrit = true
        if (libre !== texte) {
          choix.delta.content = libre
          modifie = true
        }
      }
    }

    let avant = ''
    if (choix.finish_reason && retenu) {
      // Le texte libre de ce morceau doit sortir avant ce qu'on solde.
      if (choix.delta?.content) {
        avant = ligne({ content: choix.delta.content })
        choix.delta.content = ''
      }
      const { sortie, appel } = solder()
      avant += sortie
      if (appel) choix.finish_reason = 'tool_calls'
      modifie = true
    }
    return avant + (modifie ? `data: ${JSON.stringify(json)}` : brute) + '\n'
  }

  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        tampon += decoder.decode(chunk, { stream: true })
        const lignes = tampon.split('\n')
        tampon = lignes.pop() ?? ''
        const sortie = lignes.map(traiter).join('')
        if (sortie) controller.enqueue(encoder.encode(sortie))
      },
      flush(controller) {
        const sortie = (tampon ? traiter(tampon) : '') + solder().sortie
        if (sortie) controller.enqueue(encoder.encode(sortie))
      },
    }),
  )
}
