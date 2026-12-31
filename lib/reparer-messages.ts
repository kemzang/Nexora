/**
 * @file Rendre envoyable un historique d'outils abime.
 *
 * Claude, DeepSeek et OpenAI exigent UNE reponse pour chaque appel d'outil,
 * juste apres lui. Un arret en plein travail laisse un appel sans reponse, et
 * la conversation est alors refusee (400) a chaque nouvel essai, puisque le
 * meme historique repart. Verifie en production le 14 decembre 2026, chez
 * Claude comme chez DeepSeek.
 *
 * La reparation se fait sur le format OpenAI, avant toute traduction, pour
 * valoir chez tous les fournisseurs :
 *  - un appel sans reponse recoit une reponse qui dit la verite ;
 *  - une reponse sans appel est retiree ;
 *  - de deux reponses au meme appel, on garde la derniere, la plus complete ;
 *  - un appel sans nom de fonction est retire : il faisait echouer toute la
 *    requete.
 *
 * Un historique sain est rendu tel quel, au meme octet : le cache du
 * fournisseur depend du prefixe.
 */

export const OUTIL_SANS_REPONSE =
  'No result: this tool call was interrupted before it finished. It may or may not have taken effect.'

export function reparerMessages(messages: any[]): any[] {
  const sortie: any[] = []
  let modifie = false

  for (let i = 0; i < messages.length; i++) {
    let msg = messages[i]
    if (Array.isArray(msg?.tool_calls)) {
      const bons = msg.tool_calls.filter((t: any) => t?.function?.name)
      if (bons.length < msg.tool_calls.length) {
        modifie = true
        const { tool_calls: _abimes, ...reste } = msg
        msg = bons.length > 0 ? { ...reste, tool_calls: bons } : { ...reste, content: reste.content ?? '' }
      }
    }
    if (msg?.role === 'tool') {
      // Les reponses legitimes sont consommees avec leur appel, plus bas.
      modifie = true
      continue
    }
    sortie.push(msg)
    if (msg?.role !== 'assistant' || !Array.isArray(msg.tool_calls) || msg.tool_calls.length === 0) {
      continue
    }

    const reponses = new Map<string, any>()
    const recues: any[] = []
    while (messages[i + 1]?.role === 'tool') {
      const r = messages[++i]
      recues.push(r)
      reponses.set(r.tool_call_id, r)
    }
    const ids = new Set(msg.tool_calls.map((t: any) => t?.id))
    const saines =
      recues.length === ids.size && reponses.size === ids.size && recues.every((r) => ids.has(r.tool_call_id))
    if (saines) {
      sortie.push(...recues)
      continue
    }
    modifie = true
    for (const id of ids) {
      sortie.push(
        reponses.get(id as string) ?? { role: 'tool', tool_call_id: id, content: OUTIL_SANS_REPONSE },
      )
    }
  }
  return modifie ? sortie : messages
}
