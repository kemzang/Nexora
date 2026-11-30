import { serviceClient } from '@/lib/organizations'

/**
 * Evenements consignes. Chaine libre en base (ajouter un evenement ne doit
 * pas exiger une migration), mais type ici pour que l'appelant ne puisse pas
 * inventer une variante orthographique d'un verbe existant — un journal ou
 * la meme action s'ecrit de trois facons n'est pas interrogeable.
 */
export type ActionAudit =
  | 'org.created'
  | 'member.invited'
  | 'member.invite_revoked'
  | 'member.joined'
  | 'member.removed'
  | 'member.role_changed'
  | 'key.created'
  | 'key.revoked'
  | 'org.models_changed'
  | 'member.cap_changed'
  | 'org.key_added'
  | 'org.key_removed'
  | 'key.ips_changed'
  | 'org.domain_claimed'
  | 'org.domain_verified'

export interface EntreeAudit {
  action: ActionAudit
  /** Nul pour une action hors organisation (compte individuel). */
  organizationId?: string | null
  actorId?: string | null
  /** FIGEE : l'acteur peut etre supprime, le journal doit rester lisible. */
  actorEmail?: string | null
  /** Sur quoi : adresse du membre, prefixe de clef, nom d'equipe. */
  target?: string | null
  metadata?: Record<string, unknown>
}

/**
 * Noms de champs dont la valeur ne doit jamais entrer dans le journal.
 *
 * Le journal est consultable par tous les administrateurs d'une equipe. Y
 * laisser tomber une clef en clair serait pire que de n'avoir aucun journal :
 * on transformerait un outil de securite en fuite. Le filtre est volontairement
 * large — un faux positif coute une valeur masquee, un faux negatif coute une
 * clef.
 */
const CHAMPS_SENSIBLES =
  /(token|secret|password|passwd|api_?key|authorization|cookie|session|bearer|private)/i

/** Valeur qui ressemble a une clef Nexora, quel que soit le nom du champ. */
const RESSEMBLE_A_UNE_CLEF = /\bnxr_[A-Za-z0-9_-]{8,}/

export function nettoyerMetadata(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const sortie: Record<string, unknown> = {}
  for (const [cle, valeur] of Object.entries(metadata)) {
    if (CHAMPS_SENSIBLES.test(cle)) {
      sortie[cle] = '[masque]'
      continue
    }
    if (typeof valeur === 'string' && RESSEMBLE_A_UNE_CLEF.test(valeur)) {
      sortie[cle] = '[masque]'
      continue
    }
    if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
      sortie[cle] = nettoyerMetadata(valeur as Record<string, unknown>)
      continue
    }
    sortie[cle] = valeur
  }
  return sortie
}

/**
 * Adresse d'un compte, pour la figer dans la ligne (acteur ou cible).
 *
 * Un aller-retour de plus par evenement consigne — acceptable : on ne
 * consigne pas sur le chemin chaud, mais sur des actions rares
 * (invitation, retrait, creation de clef). Si la lecture echoue, on ecrit
 * quand meme la ligne sans adresse : une trace incomplete vaut mieux que
 * pas de trace.
 */
export async function adresseUtilisateur(userId: string): Promise<string | null> {
  try {
    const { data } = await serviceClient().auth.admin.getUserById(userId)
    return data?.user?.email ?? null
  } catch {
    return null
  }
}

/**
 * Consigne une action.
 *
 * Detachee et silencieuse, comme les autres ecritures hors chemin critique :
 * une panne du journal ne doit pas empecher de retirer un membre. Le prix de
 * ce choix est qu'une ligne peut manquer ; l'alternative — refuser l'action
 * quand le journal tombe — transformerait un incident mineur en blocage de
 * l'administration d'equipe.
 */
export async function enregistrerAudit(
  entree: EntreeAudit,
  db?: { from: (t: string) => any },
): Promise<void> {
  try {
    await (db ?? serviceClient()).from('audit_log').insert({
      organization_id: entree.organizationId ?? null,
      actor_id: entree.actorId ?? null,
      actor_email: entree.actorEmail ?? null,
      action: entree.action,
      target: entree.target ?? null,
      metadata: nettoyerMetadata(entree.metadata ?? {}),
    })
  } catch {
    // Volontairement muet : voir plus haut.
  }
}
