/**
 * Validation partagee des formulaires Enterprise et start-up.
 *
 * Le filtre qui compte est le domaine du courriel : une entreprise ecrit
 * depuis le sien. Exiger des documents des le premier contact ferait fuir les
 * bons prospects autant que les curieux — la verification d'entite a sa place
 * au moment du contrat, pas de la prise de contact. Le programme start-up fait
 * exception : on y accorde une remise, donc une preuve est legitime.
 */

/** Domaines grand public : refuses comme « courriel professionnel ». */
const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.fr', 'ymail.com',
  'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr', 'live.com',
  'msn.com', 'aol.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'gmx.com', 'gmx.fr', 'mail.com',
  'yandex.com', 'zoho.com', 'tutanota.com', 'fastmail.com',
  'orange.fr', 'free.fr', 'laposte.net', 'sfr.fr', 'wanadoo.fr',
  'qq.com', '163.com', '126.com',
])

/** Domaines jetables les plus courants. */
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com',
  'throwaway.email', 'yopmail.com', 'trashmail.com', 'getnada.com',
  'sharklasers.com', 'temp-mail.org', 'dispostable.com',
])

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i

export type EmailVerdict =
  | { ok: true; domain: string }
  | { ok: false; reason: 'invalid' | 'free' | 'disposable' }

export function checkWorkEmail(raw: string): EmailVerdict {
  const email = raw.trim().toLowerCase()
  if (!EMAIL_RE.test(email)) return { ok: false, reason: 'invalid' }
  const domain = email.split('@')[1]
  if (DISPOSABLE_DOMAINS.has(domain)) return { ok: false, reason: 'disposable' }
  if (FREE_EMAIL_DOMAINS.has(domain)) return { ok: false, reason: 'free' }
  return { ok: true, domain }
}

/** Normalise une adresse de site et en extrait le domaine comparable. */
export function siteDomain(raw: string): string | null {
  try {
    const url = new URL(raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`)
    return url.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

/**
 * Le courriel vient-il du domaine declare ?
 *
 * Non bloquant : une entreprise peut legitimement ecrire depuis un sous-domaine
 * ou une marque differente. C'est un signal pour la revue, pas un refus.
 */
export function emailMatchesSite(email: string, website: string): boolean {
  const e = checkWorkEmail(email)
  const s = siteDomain(website)
  if (!e.ok || !s) return false
  return e.domain === s || e.domain.endsWith(`.${s}`) || s.endsWith(`.${e.domain}`)
}

export const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1000+'] as const
export const TIMELINES = ['immediate', '1-3m', '3-6m', 'exploring'] as const
/*
 * `zdr` s'ajoute aux cinq d'origine. C'est la premiere question de tout
 * service securite, et la seule du lot a laquelle nous repondions deja oui
 * sans jamais le proposer a cocher : rien du contenu n'est ecrit dans notre
 * base ni dans nos journaux. La demande arrivait donc en texte libre, ou
 * pas du tout.
 */
export const REQUIREMENTS = ['sso', 'sla', 'invoicing', 'residency', 'zdr', 'onprem'] as const
export const IDES = ['vscode', 'jetbrains', 'cli'] as const

/**
 * Les modeles que l'equipe veut utiliser.
 *
 * Ce n'est pas une preference esthetique : elle decide du cout par siege et
 * de ce qu'il faut negocier. Une equipe qui vise Claude sur tout son volume
 * ne se chiffre pas comme une equipe qui apporte sa propre clef. On le
 * demandait jusqu'ici en creux, dans le champ libre.
 */
export const PREFERRED_MODELS = ['claude', 'gemini', 'deepseek', 'byok'] as const
export const FUNDING_STAGES = ['bootstrapped', 'pre-seed', 'seed', 'series-a+'] as const
export const PROOF_TYPES = ['registration', 'accelerator', 'funding', 'other'] as const

/**
 * Programme start-up — FERME AUX NOUVELLES DEMANDES le 28 novembre 2026.
 *
 * La page publique, les liens de pied de page et la route de soumission ont
 * ete retires. La constante reste parce que les demandes deja recues doivent
 * encore pouvoir etre traitees et que les courriels d'approbation citent ses
 * conditions.
 *
 * Pourquoi la fermeture : au pire cas — quota entierement consomme sur le
 * modele le plus couteux — Pro remise perd 1,93 $ en taxe absorbee et encore
 * 0,38 $ une fois Paddle passe en hors taxe, parce que les 0,50 $ fixes de
 * commission mangent la remise. Une remise qui ne tient que si le client ne
 * se sert pas du produit n'est pas une offre, c'est un pari.
 */
export const STARTUP_PROGRAM = {
  // 20 % et non 30 : a 30 %, un client Business tombait a 21 $ pour un cout
  // d'API pouvant atteindre 21,82 $ — la remise rendait le forfait
  // deficitaire au pire cas, et Pro ne gardait que 22 centimes de marge.
  discountPercent: 20,
  durationMonths: 12,
  // Business sort du programme le 28 novembre 2026. Le calcul qui l'y avait
  // laisse supposait moitie entree / moitie sortie ET prenait Opus pour le
  // modele le plus couteux. Les deux etaient faux : la sortie coute quatre a
  // cinq fois l'entree, et a credit egal c'est DeepSeek — puis Gemini Pro des
  // 60 % de sortie — qui coute le plus cher, pas Opus. Recalcule correctement,
  // Business remise encaisse 24 $ pour 24 $ de cout des 50 % de sortie, et
  // perd au-dela. Pro remise garde 0,60 $ a 50 %, ce qui tient.
  eligiblePlans: ['pro'] as const,
  maxAgeYears: 3,
  maxTeamSize: 10,
  maxFundingUsd: 500_000,
} as const

export type StartupEligibility = { eligible: boolean; reasons: string[] }

/** Verifie les criteres annonces. Informatif : la decision reste humaine. */
export function checkStartupEligibility(input: {
  foundedYear: number
  teamSize: number
  fundingStage: string
}): StartupEligibility {
  const reasons: string[] = []
  const age = new Date().getFullYear() - input.foundedYear
  if (age > STARTUP_PROGRAM.maxAgeYears) {
    reasons.push(`Founded ${age} years ago (limit: ${STARTUP_PROGRAM.maxAgeYears})`)
  }
  if (input.teamSize > STARTUP_PROGRAM.maxTeamSize) {
    reasons.push(`${input.teamSize} developers (limit: ${STARTUP_PROGRAM.maxTeamSize})`)
  }
  if (input.fundingStage === 'series-a+') {
    reasons.push('Series A or beyond')
  }
  return { eligible: reasons.length === 0, reasons }
}
