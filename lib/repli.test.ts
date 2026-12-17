import { describe, expect, it } from 'vitest'
import {
  delaiAvantNouvelEssai,
  echecDuCompte,
  essayerDansLOrdre,
  sortieAbordable,
  sortiePourLeModele,
  vautUnAutreEssai,
} from './repli'

type M = { id: string; provider: string }
const SONNET = { id: 'claude-sonnet', provider: 'Anthropic' }
const HAIKU = { id: 'claude-haiku', provider: 'Anthropic' }
const OPUS = { id: 'claude-opus', provider: 'Anthropic' }
const DEEPSEEK = { id: 'deepseek-chat', provider: 'DeepSeek' }
const GLM = { id: 'glm-flash', provider: 'OpenRouter' }
const GEMINI = { id: 'gemini-flash', provider: 'Google' }

const ANTHROPIC_A_SEC = new Response(
  JSON.stringify({ error: { message: 'Your credit balance is too low to access the Anthropic API.' } }),
  { status: 400 },
)

function scenario(reponses: Record<string, () => Response>, sansClef: string[] = []) {
  return (candidats: M[]) =>
    essayerDansLOrdre({
      candidats,
      max: 3,
      fournisseur: (c) => c.provider,
      preparer: async (c) => (sansClef.includes(c.id) ? null : { clefDuClient: false }),
      envoyer: async (c) => reponses[c.id](),
      attendre: async () => {},
    })
}

describe('repli entre fournisseurs', () => {
  it('credits Claude epuises : DeepSeek repond, sans brûler les tentatives sur Haiku et Opus', async () => {
    const issue = await scenario({
      'claude-sonnet': () => ANTHROPIC_A_SEC.clone(),
      'claude-haiku': () => ANTHROPIC_A_SEC.clone(),
      'claude-opus': () => ANTHROPIC_A_SEC.clone(),
      'deepseek-chat': () => new Response('{"ok":true}', { status: 200 }),
    })([SONNET, HAIKU, OPUS, DEEPSEEK])
    expect(issue.gagnant?.candidat.id).toBe('deepseek-chat')
    expect(issue.tentes.map((c) => c.id)).toEqual(['claude-sonnet', 'deepseek-chat'])
  })

  it('clef refusee (401) chez un fournisseur : on passe au suivant', async () => {
    const issue = await scenario({
      'claude-sonnet': () => new Response('{"error":"invalid x-api-key"}', { status: 401 }),
      'deepseek-chat': () => new Response('{}', { status: 200 }),
    })([SONNET, DEEPSEEK])
    expect(issue.gagnant?.candidat.id).toBe('deepseek-chat')
  })

  it('un candidat sans clef ne consomme pas de tentative', async () => {
    const issue = await scenario(
      {
        'claude-sonnet': () => new Response('', { status: 500 }),
        'glm-flash': () => new Response('', { status: 500 }),
        'deepseek-chat': () => new Response('{}', { status: 200 }),
      },
      ['claude-haiku', 'claude-opus'],
    )([SONNET, HAIKU, OPUS, GLM, DEEPSEEK])
    expect(issue.gagnant?.candidat.id).toBe('deepseek-chat')
  })

  it("une requete malformee n'est pas reessayee ailleurs", async () => {
    const issue = await scenario({
      'claude-sonnet': () => new Response('{"error":"messages: field required"}', { status: 400 }),
      'deepseek-chat': () => new Response('{}', { status: 200 }),
    })([SONNET, DEEPSEEK])
    expect(issue.gagnant).toBeNull()
    expect(issue.dernierEchec?.status).toBe(400)
  })

  it("une saturation passagere n'ecarte pas les autres modeles du fournisseur", async () => {
    expect(vautUnAutreEssai(429, 'rate limited')).toBe(true)
    expect(echecDuCompte(429, 'rate limited')).toBe(false)
    expect(echecDuCompte(402)).toBe(true)
  })

  it("la clef d'une equipe refusee ne condamne pas notre compte", async () => {
    let appelsHaiku = 0
    const issue = await essayerDansLOrdre({
      candidats: [SONNET, HAIKU],
      max: 3,
      fournisseur: (c) => c.provider,
      preparer: async (c) => ({ clefDuClient: c.id === 'claude-sonnet' }),
      envoyer: async (c) => {
        if (c.id === 'claude-haiku') appelsHaiku++
        return c.id === 'claude-sonnet'
          ? new Response('', { status: 401 })
          : new Response('{}', { status: 200 })
      },
    })
    expect(appelsHaiku).toBe(1)
    expect(issue.gagnant?.candidat.id).toBe('claude-haiku')
  })
})

describe('panne de credit chez plusieurs fournisseurs (15 decembre 2026)', () => {
  const OPENROUTER_A_SEC = () =>
    new Response(
      JSON.stringify({ error: { message: 'This request requires more credits, or fewer max_tokens.', code: 402 } }),
      { status: 402 },
    )
  const GOOGLE_GRATUIT = () =>
    new Response(
      JSON.stringify({ error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details.' } }),
      { status: 429 },
    )

  it('trois fournisseurs a sec ne consomment pas les trois tentatives : DeepSeek repond', async () => {
    const issue = await scenario({
      'claude-sonnet': () => ANTHROPIC_A_SEC.clone(),
      'glm-flash': OPENROUTER_A_SEC,
      'gemini-flash': GOOGLE_GRATUIT,
      'deepseek-chat': () => new Response('{}', { status: 200 }),
    })([SONNET, GLM, GEMINI, DEEPSEEK])
    expect(issue.gagnant?.candidat.id).toBe('deepseek-chat')
    expect(issue.tentes.map((c) => c.id)).toEqual([
      'claude-sonnet',
      'glm-flash',
      'gemini-flash',
      'deepseek-chat',
    ])
  })

  it('les vraies pannes restent plafonnees a trois tentatives', async () => {
    const DS2 = { id: 'deepseek-2', provider: 'DeepSeek2' }
    const issue = await scenario({
      'claude-sonnet': () => new Response('', { status: 500 }),
      'glm-flash': () => new Response('', { status: 500 }),
      'gemini-flash': () => new Response('', { status: 500 }),
      'deepseek-2': () => new Response('{}', { status: 200 }),
    })([SONNET, GLM, GEMINI, DS2])
    expect(issue.gagnant).toBeNull()
    expect(issue.tentes).toHaveLength(3)
  })
})

describe('longueur de reponse par modele', () => {
  it('un repli ne recoit pas la longueur prevue pour le premier modele', () => {
    expect(sortiePourLeModele(64_000, { maxOutput: 16_384, contextWindow: 131_000 })).toBe(16_384)
    expect(sortiePourLeModele(64_000, { maxOutput: 943_718, contextWindow: 128_000 })).toBe(32_000)
    expect(sortiePourLeModele(4_096, { maxOutput: 64_000, contextWindow: 1_000_000 })).toBe(4_096)
  })

  it("credit bas chez OpenRouter : on redemande plus court, avec une marge", () => {
    const texte = 'You requested up to 64000 tokens, but can only afford 14093.'
    expect(sortieAbordable(402, texte)).toBe(12_683)
    expect(sortieAbordable(402, 'can only afford 100')).toBeNull()
    expect(sortieAbordable(429, texte)).toBeNull()
    expect(sortieAbordable(402, 'payment required')).toBeNull()
  })
})

describe('nouvel essai avant de changer de modele', () => {
  it('une surcharge passagere : le modele choisi repond au deuxieme essai', async () => {
    let n = 0
    const issue = await scenario({
      'claude-sonnet': () => (n++ === 0 ? new Response('', { status: 529 }) : new Response('{}', { status: 200 })),
    })([SONNET, DEEPSEEK])
    expect(issue.gagnant?.candidat.id).toBe('claude-sonnet')
  })

  it('une connexion refusee passe au suivant au lieu de tout casser', async () => {
    const issue = await scenario({
      'claude-sonnet': () => { throw new TypeError('fetch failed') },
      'deepseek-chat': () => new Response('{}', { status: 200 }),
    })([SONNET, DEEPSEEK])
    expect(issue.gagnant?.candidat.id).toBe('deepseek-chat')
  })

  it('croit le delai annonce, et n attend pas s il est long', () => {
    const r = (status: number, h = {}) => new Response('', { status, headers: h })
    expect(delaiAvantNouvelEssai(r(429, { 'retry-after': '2' }))).toBe(2000)
    expect(delaiAvantNouvelEssai(r(429, { 'retry-after': '60' }))).toBeNull()
    expect(delaiAvantNouvelEssai(r(429))).toBeNull()
    expect(delaiAvantNouvelEssai(r(400))).toBeNull()
    expect(delaiAvantNouvelEssai(r(504))).toBeNull()
  })
})

describe('limite de depense atteinte chez le fournisseur', () => {
  const texte = JSON.stringify({
    error: {
      message:
        'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.',
    },
  })
  it('compte comme un refus du compte, donc on passe a un autre fournisseur', () => {
    expect(vautUnAutreEssai(400, texte)).toBe(true)
    expect(echecDuCompte(400, texte)).toBe(true)
  })
  it("une vraie erreur de requete n'est pas confondue", () => {
    expect(vautUnAutreEssai(400, '{"error":{"message":"messages.0.content is required"}}')).toBe(false)
  })
})
