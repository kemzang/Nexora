/**
 * La phrase utile d'une erreur de fournisseur, sans ce qui nous identifie.
 *
 * Les fournisseurs renvoient du JSON (`{"error":{"message":…}}`) truffe de
 * metadonnees de compte. On ne garde que le message, nettoye et raccourci.
 *
 * Ce que l'utilisateur ne doit jamais lire, et qui arrivait jusqu'a lui le
 * 9 decembre 2026 :
 *
 *   "Adding credits at https://openrouter.ai/settings/credits raises your
 *    in-flight budget, up to a capped ceiling."
 *
 * Deux problemes dans une seule phrase. Elle nomme notre fournisseur, qui
 * est un detail d'implementation : le client paie Nexora. Et elle lui dit
 * d'aller recharger un compte qui n'est pas le sien — une instruction qu'il
 * ne peut pas suivre, sur un portail ou il n'a rien a faire.
 *
 * On retire donc les phrases qui parlent de facturation chez le
 * fournisseur, et on garde le reste : « This request would exceed your
 * available credits… » reste vrai et utile.
 */

/** Les services que nous appelons. Leur nom ne regarde pas le client. */
const FOURNISSEURS =
  /\b(openrouter|anthropic|openai|deepseek|mistral|together ?ai|groq|fireworks|cerebras|novita|siliconflow)\b/i

/** Ce qui ne peut concerner que NOTRE compte chez eux. */
const FACTURATION =
  /\b(add(ing)? credits?|top ?up|billing|upgrade your plan|plans? ?(&|and) ?billing|payment method|settings\/credits)\b/i

/** Decoupe en phrases en gardant leur ponctuation. */
function phrases(texte: string): string[] {
  return texte.split(/(?<=[.!?])\s+/).filter((p) => p.trim().length > 0)
}

export function messageDuFournisseur(texte: string): string {
  let message = texte
  try {
    const json = JSON.parse(texte)
    const candidat =
      (typeof json?.error === 'string' ? json.error : json?.error?.message) ??
      json?.message
    if (typeof candidat === 'string' && candidat.trim()) message = candidat
  } catch {
    // Pas du JSON : le texte tel quel, nettoye ci-dessous.
  }

  // Identifiants de compte : les notres, chez eux.
  message = message.replace(/\buser_[A-Za-z0-9]{10,}\b/g, '')

  /*
   * On jette la PHRASE entiere, pas seulement l'adresse.
   *
   * Masquer l'URL laisserait « Adding credits at  raises your in-flight
   * budget » — une consigne tronquee, toujours inapplicable, et qui a l'air
   * d'un bogue. Une phrase qui envoie l'utilisateur vers un portail de
   * facturation n'a aucune version utile pour lui.
   */
  const gardees = phrases(message).filter(
    (p) => !(/\bhttps?:\/\//i.test(p) || FACTURATION.test(p)),
  )
  message = (gardees.length > 0 ? gardees.join(' ') : message).trim()

  // Ce qui resterait d'une adresse ou d'un nom de fournisseur dans une
  // phrase par ailleurs utile.
  message = message
    .replace(/\bhttps?:\/\/\S+/gi, '')
    .replace(FOURNISSEURS, 'the model provider')
    .replace(/\s{2,}/g, ' ')
    // Fonction de remplacement plutot que la reference '$1' : ecrite en
    // litteral, elle est lue comme un prix en dur par la garde
    // `lib/prix-source-unique.test.ts`.
    .replace(/\s+([.,;:!?])/g, (_m, ponctuation: string) => ponctuation)
    .trim()

  if (!message) return 'The model provider returned an error.'
  return message.length > 300 ? `${message.slice(0, 297)}...` : message
}
