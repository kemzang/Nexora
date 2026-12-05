/**
 * Les faits annonces dans les quatre langues doivent etre les faits du code.
 *
 * `PLANS` (lib/models.ts) est la verite : c'est lui que le serveur applique.
 * `translations.planFeatures` le repete en francais, anglais, espagnol et
 * portugais, pour que la page de tarifs soit traduite.
 *
 * Cette copie a derive DEUX fois en une journee, le 1er decembre 2026 :
 *
 *   - le plan gratuit annoncait « 6 modeles » alors qu'il en a neuf ;
 *   - Enterprise promettait « SSO + 24/7 support » alors que le SSO
 *     n'existe pas et attend Supabase Pro.
 *
 * On ne peut pas deriver les puces du code sans perdre la traduction. On
 * verifie donc les FAITS — credits, requetes par jour, sieges minimum — en
 * lisant les nombres dans chaque langue, et on interdit de nommer une
 * fonctionnalite qui n'existe pas.
 *
 * La prose reste libre : c'est du marketing, et il doit pouvoir respirer.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { PLANS, type PlanId } from './models'

const SOURCE = readFileSync('lib/i18n/translations.ts', 'utf8')

/** Les blocs `planFeatures`, un par langue. */
function parLangue(): { langue: number; plans: Record<string, string[]> }[] {
  const blocs: { langue: number; plans: Record<string, string[]> }[] = []
  const re = /planFeatures: \{([\s\S]*?)\n    \},/g
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(SOURCE)) !== null) {
    const plans: Record<string, string[]> = {}
    // `(?=\n|$)` et non `\n` : la regex exterieure consomme le saut de
    // ligne qui suit la DERNIERE entree, si bien qu'exiger un `\n`
    // ratait `enterprise` dans les quatre langues — en silence, puisque
    // les quatre autres plans passaient.
    for (const [, nom, contenu] of m[1].matchAll(/(\w+): \[([\s\S]*?)\],?(?=\n|$)/g)) {
      // Les deux styles de guillemets : le francais passe en doubles des
      // qu'une puce contient une apostrophe (« Journal d'audit… »), et ne
      // lire que les simples en perdait la moitie, en silence.
      plans[nom] = [
        ...contenu.matchAll(/'([^']*)'|"([^"]*)"/g),
      ].map((x) => x[1] ?? x[2])
    }
    blocs.push({ langue: i++, plans })
  }
  return blocs
}

/**
 * Les nombres d'une puce, en millions/milliers developpes.
 *
 * « 500k crédits/mois » et « 500K credits/month » donnent tous deux 500000,
 * « 4M » donne 4000000. Les espaces insecables des nombres francais sont
 * retires avant lecture.
 */
function nombresDe(texte: string): number[] {
  // Separateurs de milliers, toutes langues : l'espagnol et le portugais
  // ecrivent « 2.000 », le francais « 2 000 » avec une espace insecable,
  // l'anglais « 2,000 ». Un point suivi d'exactement trois chiffres est
  // un separateur de milliers, pas une decimale.
  const t = texte
    .replace(/[\u00a0\u202f\s,]/g, '')
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
  return [...t.matchAll(/(\d+(?:\.\d+)?)([kKmM])?/g)].map(([, n, suffixe]) => {
    const v = parseFloat(n)
    if (suffixe === 'k' || suffixe === 'K') return v * 1_000
    if (suffixe === 'm' || suffixe === 'M') return v * 1_000_000
    return v
  })
}

const LANGUES = ['fr', 'en', 'es', 'pt']

describe('les offres traduites disent les faits du code', () => {
  const blocs = parLangue()

  it('les quatre langues sont presentes', () => {
    expect(blocs).toHaveLength(4)
  })

  for (const plan of ['free', 'starter', 'pro', 'business'] as PlanId[]) {
    describe(plan, () => {
      it('annonce le bon nombre de credits', () => {
        const attendu = PLANS[plan].tokensPerMonth
        blocs.forEach((b, i) => {
          const puce = (b.plans[plan] ?? []).find((p) => /credit|crédit|crédito/i.test(p))
          expect(puce, `${LANGUES[i]} / ${plan} : aucune puce de credits`).toBeTruthy()
          expect(
            nombresDe(puce!),
            `${LANGUES[i]} / ${plan} : « ${puce} » ne contient pas ${attendu}`,
          ).toContain(attendu)
        })
      })

      it('annonce le bon plafond journalier', () => {
        const attendu = PLANS[plan].maxRequestsPerDay
        blocs.forEach((b, i) => {
          const puce = (b.plans[plan] ?? []).find((p) =>
            /requ[eê]t|request|solicitud|requisi/i.test(p),
          )
          expect(puce, `${LANGUES[i]} / ${plan} : aucune puce de requetes`).toBeTruthy()
          expect(
            nombresDe(puce!),
            `${LANGUES[i]} / ${plan} : « ${puce} » ne contient pas ${attendu}`,
          ).toContain(attendu)
        })
      })
    })
  }

  it('Enterprise annonce le bon minimum de sieges', () => {
    blocs.forEach((b, i) => {
      const puce = (b.plans.enterprise ?? []).find((p) =>
        /si[eè]ge|seat|asiento|assento/i.test(p) && /minim|m[ií]nim/i.test(p),
      )
      expect(puce, `${LANGUES[i]} : aucune puce « sieges minimum »`).toBeTruthy()
      expect(nombresDe(puce!)).toContain(10)
    })
  })

  it("ne promet aucune fonctionnalite qui n'existe pas", () => {
    /*
     * Liste noire explicite, et non deduction : une fonctionnalite absente
     * du code ne s'y lit pas, donc on ne peut pas la deviner. On y inscrit
     * ce qu'on a promis a tort, et ce qu'on sera tente de promettre avant
     * de l'avoir.
     */
    const PAS_ENCORE = [
      { motif: /\bSSO\b|\bSAML\b/i, quoi: 'SSO / SAML — attend Supabase Pro' },
      { motif: /\bSCIM\b/i, quoi: 'SCIM — pas commence' },
      { motif: /\bHIPAA\b/i, quoi: 'HIPAA — pas commence' },
      { motif: /\bSOC ?2\b/i, quoi: 'SOC 2 — aucune certification obtenue' },
    ]
    const fautifs: string[] = []
    blocs.forEach((b, i) => {
      for (const [plan, puces] of Object.entries(b.plans)) {
        for (const puce of puces) {
          for (const { motif, quoi } of PAS_ENCORE) {
            if (motif.test(puce)) {
              fautifs.push(`${LANGUES[i]} / ${plan} : « ${puce} » → ${quoi}`)
            }
          }
        }
      }
    })
    expect(fautifs).toEqual([])
  })

  it('aucune langue ne cite un modele — ils viennent du catalogue', () => {
    // Meme raison que lib/plans-features.test.ts cote `PLANS.features` :
    // un nom de modele recopie derive des qu'on touche au catalogue.
    const noms = ['Claude Opus', 'Claude Sonnet', 'Claude Haiku', 'Gemini', 'DeepSeek', 'GLM', 'Qwen', 'GPT-OSS']
    const fautifs: string[] = []
    blocs.forEach((b, i) => {
      for (const [plan, puces] of Object.entries(b.plans)) {
        for (const puce of puces) {
          for (const nom of noms) {
            if (puce.includes(nom)) fautifs.push(`${LANGUES[i]} / ${plan} : « ${puce} »`)
          }
        }
      }
    })
    expect(fautifs).toEqual([])
  })
})
