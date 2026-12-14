import { describe, expect, it } from 'vitest'
import { delaiAvantNouvelEssai, echecDuCompte, essayerDansLOrdre, vautUnAutreEssai } from './repli'

type M = { id: string; provider: string }
const SONNET = { id: 'claude-sonnet', provider: 'Anthropic' }
const HAIKU = { id: 'claude-haiku', provider: 'Anthropic' }
const OPUS = { id: 'claude-opus', provider: 'Anthropic' }
const DEEPSEEK = { id: 'deepseek-chat', provider: 'DeepSeek' }
const GLM = { id: 'glm-flash', provider: 'OpenRouter' }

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
