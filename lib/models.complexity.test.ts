import { describe, expect, it } from 'vitest'
import {
  analyzeComplexity,
  AGENT_MESURE,
  prefererAgentsMesures,
  getFailoverCandidates,
  getModelsForPlan,
  MODELS,
  PLANS,
  selectBestModel,
} from './models'

/** Un message d'agent : une courte demande noyee dans du contexte injecte. */
function agentMessage(ask: string, fileLines = 400): string {
  const file = Array.from(
    { length: fileLines },
    (_, i) => `  const value${i} = compute(${i})`,
  ).join('\n')
  return `${ask}\n\n\`\`\`ts\n${file}\n\`\`\``
}

describe('analyzeComplexity', () => {
  it("juge la demande de l'utilisateur, pas la derniere sortie d'outil", () => {
    // Une boucle d'agent : la demande est simple, mais le fichier relu parle
    // d'architecture et de refonte. Le modele ne doit pas changer pour ca.
    const demande = { role: 'user', content: 'renomme cette variable en userCount' }
    const avant = analyzeComplexity([demande])
    const apresOutil = analyzeComplexity([
      demande,
      { role: 'assistant', content: '' },
      {
        role: 'tool',
        content:
          "// TODO refactor the whole architecture, redesign the payment module, migrate the database schema and optimize performance",
      },
    ])
    expect(apresOutil).toBe(avant)
  })

  it('ne confond plus le volume du contexte avec la difficulte', () => {
    // Meme demande triviale, avec et sans fichier joint : meme note.
    const nu = analyzeComplexity([
      { role: 'user', content: 'renomme cette variable en userCount' },
    ])
    const charge = analyzeComplexity([
      { role: 'user', content: agentMessage('renomme cette variable en userCount') },
    ])
    expect(charge).toBe(nu)
    expect(charge).toBeLessThanOrEqual(2)
  })

  it('reconnait une vraie tache de conception', () => {
    const score = analyzeComplexity([
      {
        role: 'user',
        content: agentMessage(
          "refactor l'architecture du module de paiement pour supporter plusieurs fournisseurs",
        ),
      },
    ])
    expect(score).toBeGreaterThanOrEqual(4)
  })

  it('garde une salutation au minimum, meme tard dans la conversation', () => {
    const history = Array.from({ length: 30 }, () => ({
      role: 'user' as const,
      content: agentMessage('continue'),
    }))
    const score = analyzeComplexity([...history, { role: 'user', content: 'merci !' }])
    expect(score).toBe(1)
  })

  it("n'ouvre le palier 5 que sur une specification detaillee", () => {
    const courte = analyzeComplexity([
      { role: 'user', content: agentMessage("refactor l'architecture du module") },
    ])
    expect(courte, 'huit mots ne doivent pas declencher le modele le plus cher').toBe(4)

    const detaillee = analyzeComplexity([
      {
        role: 'user',
        content: agentMessage(
          "refactor l'architecture du module de paiement. " +
            'Il faut extraire une interface par fournisseur, deplacer la logique de ' +
            'reessai dans une couche dediee, conserver la compatibilite avec les ' +
            'webhooks existants, prevoir la migration des abonnements en cours sans ' +
            'interruption de service, et documenter le contrat attendu de chaque ' +
            'implementation. Les tests doivent couvrir le cas du fournisseur ' +
            'indisponible et celui du paiement partiellement capture, ainsi que la ' +
            'reprise apres incident et la coherence des montants. Enfin, prevoir ' +
            'un mode degrade lorsque aucun fournisseur ne repond, avec mise en ' +
            'file des demandes et rejeu automatique une fois le service retabli.',
        ),
      },
    ])
    expect(detaillee).toBe(5)
  })

  it('reste borne entre 1 et 5', () => {
    const extreme = analyzeComplexity([
      {
        role: 'user',
        content:
          'refactor architecture migration optimisation securite performance scalabilite deadlock race condition algorithme complexite '.repeat(
            20,
          ),
      },
    ])
    expect(extreme).toBeLessThanOrEqual(5)
    expect(analyzeComplexity([])).toBeGreaterThanOrEqual(1)
  })
})

describe('plan Starter', () => {
  it("n'expose aucun modele que son plafond ne peut pas financer", () => {
    const CREDITS = 4_000_000
    const TOUR = 40_000 // jetons d'un tour d'agent ordinaire
    for (const id of getModelsForPlan('starter')) {
      const tours = CREDITS / (TOUR * MODELS[id].creditMultiplier)
      expect(tours, `${id} ne donne que ${tours.toFixed(0)} tours`).toBeGreaterThan(20)
    }
  })
})

describe('mode Auto', () => {
  it('prend le moins cher a capacite egale', () => {
    // Demande simple : plusieurs modeles conviennent, le prix doit trancher.
    const { model } = selectBestModel('business', undefined, [
      { role: 'user', content: 'ajoute un commentaire ici' },
    ])
    const eligibles = getModelsForPlan('business')
      .map((id) => MODELS[id])
      .filter((m) => m.capability >= 1)
    const moinsCher = Math.min(...eligibles.map((m) => m.creditMultiplier))
    expect(model.creditMultiplier).toBe(moinsCher)
  })

  it('ne propose jamais un repli plus cher que necessaire en tete de liste', () => {
    const { candidates } = getFailoverCandidates('business', undefined, [
      { role: 'user', content: 'corrige cette faute de frappe' },
    ])
    // Les deux premiers candidats doivent etre parmi les moins chers du plan.
    const tries = [...candidates].sort(
      (a, b) => a.creditMultiplier - b.creditMultiplier,
    )
    expect(candidates[0].creditMultiplier).toBe(tries[0].creditMultiplier)
  })
})

/**
 * Les marges sont l'argument commercial central : « rentable meme si le
 * client depense tout son quota sur le modele le plus cher ». Ces tests
 * empechent qu'un changement de prix, de plafond ou de remise le rende faux
 * sans que personne s'en apercoive.
 */
/**
 * Ce que Nexora touche reellement sur un abonnement.
 *
 * Les tests comparaient le cout d'API au PRIX AFFICHE. Or Paddle est Merchant
 * of Record : il preleve la taxe et sa commission avant de reverser. Mesure
 * sur une transaction reelle du 8 novembre 2026 (Starter) :
 *
 *   paye 5,00 $ -> sous-total 4,19 $ (taxe 19,25 % incluse)
 *                -> commission Paddle 0,75 $
 *                -> verse 3,44 $
 *
 * Soit 69 % du prix affiche. Un garde-fou qui raisonne sur 5 $ se trompe d'un
 * tiers, et c'est precisement la marge qu'il est cense surveiller.
 *
 * La commission est exactement 5 % + 0,50 $ (0,05 x 5 + 0,50 = 0,75).
 */
const FRAIS_PADDLE_PCT = 0.05
const FRAIS_PADDLE_FIXE = 0.5

/**
 * Taux de taxe absorbe, quand les prix Paddle sont « inclusive ».
 *
 * 19,25 % est le taux releve sur la transaction mesuree. Les taux europeens
 * montent plus haut (jusqu'a 27 %), donc ce chiffre est optimiste.
 */
const TAUX_TAXE = 0.1925

/**
 * `false` depuis le 28 novembre 2026 : le compte Paddle est passe en « Price
 * excludes tax », donc la taxe s'ajoute au prix affiche et c'est le client
 * qui la paie. Avant cela nous l'absorbions, et Pro perdait 0,04 $ au pire
 * cas — ce que ce fichier signalait en echouant.
 *
 * A repasser a `true` si le reglage Paddle revenait a « inclusive » ou a
 * « Automatic based on location ».
 */
const TAXE_ABSORBEE = false

function revenuNet(prix: number): number {
  const apresTaxe = TAXE_ABSORBEE ? prix / (1 + TAUX_TAXE) : prix
  return apresTaxe - (prix * FRAIS_PADDLE_PCT + FRAIS_PADDLE_FIXE)
}

describe('marges', () => {
  /**
   * Cout d'un nombre de jetons, pour une part de sortie donnee.
   *
   * `partSortie` valait 0.5 en dur. Or la sortie coute quatre a cinq fois
   * l'entree chez tous nos fournisseurs : une conversation en mode agent, qui
   * genere beaucoup et lit peu, coute donc nettement plus que ce que ce test
   * mesurait. Le parametre rend l'hypothese visible au lieu de la cacher.
   */
  const cout = (
    m: (typeof MODELS)[keyof typeof MODELS],
    jetons: number,
    partSortie = 0.5,
  ) =>
    (jetons * (1 - partSortie) * m.inputCostPer1K) / 1000 +
    (jetons * partSortie * m.outputCostPer1K) / 1000

  /**
   * Le modele le plus couteux d'un forfait, a credit depense egal.
   *
   * Le tri se faisait sur `creditMultiplier`, qui classe par prix d'API et non
   * par cout reel d'un credit. Opus (x22) revient a 0,40 $/Mcr et DeepSeek
   * (x1,25) a 0,60 $ : le test surveillait donc Opus, alors que c'est DeepSeek
   * qui nous coute le plus cher par credit — et c'est en plus le modele de
   * l'autocompletion, donc le plus consomme.
   */
  function modelePireCas(planId: keyof typeof PLANS, partSortie: number) {
    return getModelsForPlan(planId)
      .map((id) => MODELS[id])
      .sort(
        (a, b) =>
          cout(b, 1 / b.creditMultiplier, partSortie) -
          cout(a, 1 / a.creditMultiplier, partSortie),
      )[0]
  }

  /** Cout maximal d'un forfait : tout le quota sur son modele le plus cher. */
  function pireCas(planId: keyof typeof PLANS, partSortie = 0.5): number {
    const plan = PLANS[planId]
    const pire = modelePireCas(planId, partSortie)
    return cout(pire, plan.tokensPerMonth / pire.creditMultiplier, partSortie)
  }

  it('chaque forfait payant reste rentable au pire cas', () => {
    for (const id of ['starter', 'pro', 'business', 'enterprise'] as const) {
      const marge = revenuNet(PLANS[id].price) - pireCas(id)
      expect(
        marge,
        `${id} perd ${(-marge).toFixed(2)} $ au pire.` +
          (TAXE_ABSORBEE
            ? ' Cause : les prix Paddle sont en mode « inclusive », donc NOUS payons' +
              ' la taxe (19,25 % releves). Remede : passer le compte Paddle en' +
              ' « exclusive » (My account > Settings > Tax), puis mettre' +
              ' TAXE_ABSORBEE a false dans ce fichier.'
            : ''),
      ).toBeGreaterThan(0)
    }
  })


  it('le forfait equipe ne coute pas plus cher que des comptes individuels', () => {
    // A 35 $ le siege, Enterprise revenait a 0,875 $ le million de credits
    // contre 0,800 $ pour des comptes Pro : personne n'avait de raison de le
    // signer.
    const parMillion = (prix: number, credits: number) => prix / (credits / 1e6)
    const ent = parMillion(PLANS.enterprise.price, 40_000_000)
    const pro = parMillion(PLANS.pro.price, PLANS.pro.tokensPerMonth)
    expect(ent).toBeLessThanOrEqual(pro)
  })
})

describe('routage : corrections du 16 dec 2026', () => {
  const u = (content: string) => [{ role: 'user', content }]

  it('reconnait les mots derives, pas seulement la racine exacte', () => {
    // Le \b final empechait « architecture », « concurrency », « optimisation ».
    for (const ask of [
      "refais l'architecture du module de paiement",
      'fix the concurrency bug in the withdraw function',
      "fais l'optimisation de cette requete",
    ]) {
      expect(analyzeComplexity(u(ask)), ask).toBeGreaterThanOrEqual(4)
    }
  })

  it('reconnait les verbes francais avec leurs accents', () => {
    expect(analyzeComplexity(u('réécris ce module en entier'))).toBeGreaterThanOrEqual(4)
    expect(analyzeComplexity(u('sécurise cette route'))).toBeGreaterThanOrEqual(4)
  })

  it("un seul terme technique ne compte plus comme deux", () => {
    expect(analyzeComplexity(u('ajoute un cache simple'))).toBe(1)
  })

  it("les appels d'outils ne font pas monter la note en pleine tache", () => {
    const debut = [{ role: 'system', content: 's' }, ...u('ajoute un bouton de déconnexion')]
    const outils = Array.from({ length: 40 }, (_, i) => ({
      role: i % 2 ? 'tool' : 'assistant',
      content: 'ok',
    }))
    expect(analyzeComplexity([...debut, ...outils] as any)).toBe(analyzeComplexity(debut as any))
  })

  it('met un modele mesure en tete quand sa capacite suffit', () => {
    for (const plan of ['free', 'pro'] as const) {
      const { candidates, complexity } = getFailoverCandidates(plan, undefined, u('corrige ce bug'))
      const tete = prefererAgentsMesures(candidates.filter((c) => c.capability >= 3), complexity)[0]
      expect(AGENT_MESURE.includes(tete.id), plan).toBe(true)
    }
  })

  it('laisse le modele plus capable en tete quand la demande le demande', () => {
    const { candidates, complexity } = getFailoverCandidates(
      'pro',
      undefined,
      u("refais l'architecture du module de paiement"),
    )
    const tete = prefererAgentsMesures(candidates, complexity)[0]
    expect(tete.capability).toBeGreaterThanOrEqual(complexity)
    expect(AGENT_MESURE.includes(tete.id)).toBe(false)
  })

  it("forfait gratuit et tache difficile : le modele mesure plutot que le moins cher", () => {
    const { candidates, complexity } = getFailoverCandidates(
      'free',
      undefined,
      u("refais l'architecture du module de paiement"),
    )
    expect(complexity).toBe(4)
    const tete = prefererAgentsMesures(candidates.filter((c) => c.capability >= 3), complexity)[0]
    expect(AGENT_MESURE.includes(tete.id)).toBe(true)
  })

  it("ignore les messages automatiques de verification et de reprise", () => {
    const demande = u('ajoute un bouton de déconnexion')
    const avec = [
      ...demande,
      { role: 'assistant', content: 'fait' },
      {
        role: 'user',
        content:
          '[Automatic check before finishing — this message was added by Nexora, not typed by the user.] Check performance, concurrency, security and edge cases.',
      },
      { role: 'user', content: 'Continue the task from where you left off, using the summary above.' },
    ]
    expect(analyzeComplexity(avec as any)).toBe(analyzeComplexity(demande as any))
  })
})
