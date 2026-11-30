/**
 * @file Equipes : appartenance, roles, sieges et credits mutualises.
 *
 * Une organisation nait d'une vente, pas d'un bouton dans l'application —
 * cf. l'en-tete de la migration 013. Ce fichier ne contient donc aucune
 * creation libre : seule la route d'administration en cree une.
 *
 * Un utilisateur n'appartient qu'a une organisation. Toute la resolution de
 * quota en decoule : si `getUserOrg` renvoie quelque chose, le quota de la
 * personne est celui du pot commun, sinon c'est son plan personnel.
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { randomBytes } from 'crypto'

export type OrgRole = 'owner' | 'admin' | 'member'

export interface UserOrg {
  orgId: string
  name: string
  slug: string
  role: OrgRole
  seats: number
  creditsPerSeat: number
  status: 'active' | 'suspended' | 'cancelled'
  /** Fin du contrat. `null` = sans echeance. */
  contractEndsAt: string | null
  /**
   * Modeles que l'equipe autorise. `null` = aucune restriction.
   *
   * Pas un tableau contenant tout le catalogue : la liste des modeles bouge,
   * et une equipe qui n'a jamais rien restreint ne doit pas se retrouver
   * privee d'un modele ajoute apres coup.
   */
  allowedModels: string[] | null
  /**
   * Credits que CE membre peut consommer par mois. `null` = aucun plafond.
   *
   * A ne pas confondre avec `0`, qui coupe l'acces : les deux doivent rester
   * distinguables, sinon on ne peut plus couper quelqu'un sans lui retirer
   * son siege.
   */
  monthlyCreditCap: number | null
}

/**
 * Une organisation dont le contrat est echu ne donne plus acces au pot
 * commun — ses membres retombent sur leur plan personnel, comme si elle
 * etait suspendue.
 *
 * L'echeance est verifiee a la lecture plutot que par une tache planifiee :
 * une tache qui ne tourne pas laisse l'acces ouvert sans que personne le
 * sache, alors qu'un calcul fait sur le chemin critique ne peut pas etre
 * oublie. Le cout est d'une comparaison de dates par requete.
 */
export function isOrgActive(
  org: Pick<UserOrg, 'status' | 'contractEndsAt'>,
  now = new Date(),
): boolean {
  if (org.status !== 'active') return false
  if (!org.contractEndsAt) return true
  const end = new Date(org.contractEndsAt)
  // Une date illisible n'interdit pas l'acces. Deux raisons.
  //
  // La colonne est un timestamptz : Postgres refuserait une valeur abimee,
  // donc ce cas ne devrait pas exister. S'il se produit quand meme, couper
  // une equipe qui paie a cause d'une donnee corrompue est un degat bien
  // plus visible qu'un jour d'acces offert a tort.
  //
  // Surtout, l'affichage cote administration traite deja une date illisible
  // comme « pas d'echeance ». Couper ici donnerait un tableau de bord qui
  // n'annonce rien d'anormal pendant que l'equipe perd son acces — le pire
  // des deux mondes pour diagnostiquer.
  if (Number.isNaN(end.getTime())) return true
  return end > now
}

export function serviceClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )
}

/** Duree de validite d'une invitation. */
export const INVITE_TTL_DAYS = 14

/** Le jeton voyage dans une URL : on veut du sans-ambiguite, pas du joli. */
export function newInviteToken(): string {
  return randomBytes(32).toString('base64url')
}

/**
 * Identifiant lisible derive du nom. Ajoute un suffixe aleatoire plutot que
 * de boucler sur les collisions : deux entreprises peuvent porter le meme
 * nom, et une boucle de reessai sous contrainte unique est une source
 * classique de course entre deux creations simultanees.
 */
export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `${base || 'team'}-${randomBytes(3).toString('hex')}`
}

const CHAMPS_ORG =
  'role, monthly_credit_cap, joined_at, organizations!inner(id, name, slug, seats, credits_per_seat, status, contract_ends_at, allowed_models)'

/**
 * Une organisation de l'utilisateur, ou null s'il n'en a aucune. Une
 * organisation suspendue ou resiliee ne compte pas : ses membres retombent
 * sur leur plan personnel plutot que de se retrouver sans acces du tout.
 *
 * `orgId` designe laquelle, depuis qu'un compte peut appartenir a plusieurs
 * equipes. Sans lui, on rend la plus ancienne — un choix arbitraire mais
 * STABLE : rendre « la premiere que la base renvoie » ferait changer
 * l'equipe facturee d'un appel a l'autre, ce qui est bien pire qu'un
 * mauvais defaut.
 *
 * Si `orgId` est fourni mais que l'utilisateur n'en est pas membre, on rend
 * null plutot que de retomber sur une autre : agir sur l'equipe de quelqu'un
 * d'autre parce qu'on s'est trompe d'identifiant serait la pire des
 * tolerances.
 */
export async function getUserOrg(
  db: SupabaseClient,
  userId: string,
  orgId?: string | null,
): Promise<UserOrg | null> {
  let requete = db.from('organization_members').select(CHAMPS_ORG).eq('user_id', userId)
  if (orgId) requete = requete.eq('org_id', orgId)

  const { data, error } = await requete
    .order('joined_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error || !data) return null
  const org = data.organizations as unknown as {
    id: string
    name: string
    slug: string
    seats: number
    credits_per_seat: number
    status: UserOrg['status']
    contract_ends_at: string | null
    allowed_models: string[] | null
  }
  if (!org) return null

  const resolved: UserOrg = {
    orgId: org.id,
    name: org.name,
    slug: org.slug,
    role: data.role as OrgRole,
    seats: org.seats,
    creditsPerSeat: org.credits_per_seat,
    status: org.status,
    contractEndsAt: org.contract_ends_at ?? null,
    allowedModels: org.allowed_models ?? null,
    monthlyCreditCap:
      typeof data.monthly_credit_cap === 'number' ? data.monthly_credit_cap : null,
  }

  return isOrgActive(resolved) ? resolved : null
}

/**
 * L'equipe demandee par le client, le cas echeant.
 *
 * Lue dans la chaine de requete et non dans le corps : toutes les methodes
 * en ont une, y compris DELETE, et une seule facon de la lire vaut mieux que
 * deux selon le verbe.
 *
 * Absente = l'equipe par defaut. getUserOrg verifie de toute facon que le
 * demandeur en est membre.
 */
export function orgIdDemande(req: { url: string }): string | null {
  return new URL(req.url).searchParams.get('orgId')
}

/**
 * Toutes les equipes actives de l'utilisateur, la plus ancienne d'abord.
 *
 * Sert au selecteur du tableau de bord et a valider un `orgId` recu d'un
 * client. Les equipes suspendues ou echues sont ecartees comme ailleurs.
 */
export async function listUserOrgs(
  db: SupabaseClient,
  userId: string,
): Promise<{ orgId: string; name: string; role: OrgRole }[]> {
  const { data } = await db
    .from('organization_members')
    .select('role, organizations!inner(id, name, status, contract_ends_at)')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true })

  return ((data ?? []) as unknown as {
    role: OrgRole
    organizations: {
      id: string
      name: string
      status: UserOrg['status']
      contract_ends_at: string | null
    }
  }[])
    .filter((l) =>
      isOrgActive({ status: l.organizations.status, contractEndsAt: l.organizations.contract_ends_at }),
    )
    .map((l) => ({ orgId: l.organizations.id, name: l.organizations.name, role: l.role }))
}

/** Plafond du pot commun : sieges payes x credits par siege. */
export function orgCreditLimit(org: Pick<UserOrg, 'seats' | 'creditsPerSeat'>) {
  return org.seats * org.creditsPerSeat
}

/**
 * Credits restants dans le pot commun. La somme est faite par Postgres :
 * la route du proxy appelle ceci sur le chemin critique, et additionner en
 * TypeScript demanderait de rapatrier les lignes de tous les membres.
 */
export async function getOrgRemainingCredits(
  db: SupabaseClient,
  org: UserOrg,
): Promise<number> {
  const { data, error } = await db.rpc('organization_usage', {
    p_org_id: org.orgId,
  })
  if (error) {
    // Une panne de calcul ne doit pas couper l'acces a une equipe qui paie,
    // mais elle ne doit pas non plus ouvrir un robinet sans fin : renvoyer
    // l'infini ici donnait des credits illimites des que la fonction SQL
    // manquait — exactement ce qui arrive si la migration n'a ete appliquee
    // qu'a moitie. On retombe sur le plafond vendu, donc l'equipe continue
    // de travailler et l'exposition reste bornee par ce qu'elle a paye.
    console.error('[org] usage unavailable, falling back to full quota', error)
    return orgCreditLimit(org)
  }
  return Math.max(0, orgCreditLimit(org) - Number(data ?? 0))
}

/** Sieges occupes : membres + invitations encore valables. */
export async function countSeatsInUse(
  db: SupabaseClient,
  orgId: string,
): Promise<number> {
  const [{ count: members }, { count: invites }] = await Promise.all([
    db
      .from('organization_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('org_id', orgId),
    db
      .from('organization_invites')
      .select('id', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .is('accepted_at', null)
      .gt('expires_at', new Date().toISOString()),
  ])
  return (members ?? 0) + (invites ?? 0)
}

/** Seuls le proprietaire et les administrateurs gerent les membres. */
export function canManageMembers(role: OrgRole): boolean {
  return role === 'owner' || role === 'admin'
}

/**
 * Rattache un utilisateur a l'organisation qui declare son domaine (SSO).
 * Appele a la connexion. Ne fait rien s'il appartient deja a une equipe,
 * si aucun domaine ne correspond, ou s'il ne reste plus de siege — on ne
 * fait jamais depasser le nombre de sieges payes en silence.
 */
export async function joinOrgBySsoDomain(
  db: SupabaseClient,
  userId: string,
  email: string,
): Promise<string | null> {
  const domain = email.split('@')[1]?.toLowerCase()
  if (!domain) return null

  const existing = await db
    .from('organization_members')
    .select('org_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (existing.data) return null

  /*
   * Deux verrous avant de rattacher qui que ce soit.
   *
   * Un domaine public d'abord : rattacher `gmail.com` verserait chaque
   * nouvel inscrit Gmail dans cette organisation — son usage visible, sa
   * politique de modeles appliquee, son siege compte. Une faute de frappe
   * suffirait, sans aucune intention malveillante.
   */
  const { data: publicDomain } = await db
    .from('public_email_domains')
    .select('domain')
    .eq('domain', domain)
    .maybeSingle()
  if (publicDomain) return null

  const { data: org } = await db
    .from('organizations')
    .select('id, seats, sso_default_role')
    .contains('sso_domains', [domain])
    .eq('status', 'active')
    .maybeSingle()
  if (!org) return null

  /*
   * Ensuite la preuve de propriete. Tant que c'est un administrateur de la
   * plateforme qui saisit `sso_domains` a la main, la verification c'est
   * lui ; mais ce reglage a vocation a devenir libre-service avec le SAML,
   * et ce jour-la l'absence de preuve laisserait revendiquer le domaine de
   * n'importe quelle entreprise.
   *
   * Exiger la preuve DES MAINTENANT evite d'avoir a y penser au moment ou
   * l'oubli deviendrait une faille.
   */
  const { data: claim } = await db
    .from('org_domain_claims')
    .select('verified_at')
    .eq('organization_id', org.id)
    .eq('domain', domain)
    .maybeSingle()
  if (!claim?.verified_at) {
    console.warn(
      `[org] rattachement refuse pour ${domain} : domaine non verifie par ${org.id}`,
    )
    return null
  }

  if ((await countSeatsInUse(db, org.id)) >= org.seats) {
    console.warn('[org] sso join refused, no seat left', org.id)
    return null
  }

  const { error } = await db.from('organization_members').insert({
    org_id: org.id,
    user_id: userId,
    role: org.sso_default_role,
  })
  return error ? null : org.id
}
