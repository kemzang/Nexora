import { describe, expect, it } from 'vitest'

import { buildAnthropicBody, buildAnthropicMessages } from './anthropicMessages'

/**
 * La traduction OpenAI -> Anthropic, et ce qu'Anthropic refuse.
 *
 * Observe en production le 16 novembre :
 *
 *   messages.2.content.3: each tool_use must have a single result.
 *   Found multiple `tool_result` blocks with id: toolu_01GdGWGPNX4n6BNPLijQvv8R
 *
 * Un seul doublon fait refuser TOUTE la requete. Et comme l'historique
 * repart identique a chaque tentative, la conversation ne redemarre jamais :
 * l'utilisateur reessaie, echoue, et conclut que le produit est casse.
 *
 * Le proxy repare donc ce qu'il peut plutot que de transmettre tel quel.
 * Cette couche protege aussi les versions deja installees, qui ne seront pas
 * mises a jour avant longtemps.
 */

const appelOutil = (id: string, nom = 'readFile') => ({
  id,
  type: 'function',
  function: { name: nom, arguments: '{}' },
})

describe('buildAnthropicMessages', () => {
  it('ne laisse pas deux resultats pour un meme appel', () => {
    const msgs = buildAnthropicMessages([
      { role: 'user', content: 'lis ces fichiers' },
      { role: 'assistant', content: '', tool_calls: [appelOutil('toolu_A')] },
      { role: 'tool', tool_call_id: 'toolu_A', content: 'contenu' },
      { role: 'tool', tool_call_id: 'toolu_A', content: 'contenu (bis)' },
    ])

    const resultats = msgs[2].content.filter((c: any) => c.type === 'tool_result')
    expect(resultats).toHaveLength(1)
    // Le premier, pas le dernier : c'est celui que le modele a deja vu si la
    // conversation s'est poursuivie.
    expect(resultats[0].content).toBe('contenu')
  })

  it('ecarte un resultat sans appel correspondant', () => {
    // L'autre forme du meme refus : « each tool_result block must have a
    // corresponding tool_use block in the previous message ».
    const msgs = buildAnthropicMessages([
      { role: 'user', content: 'vas-y' },
      { role: 'assistant', content: '', tool_calls: [appelOutil('toolu_A')] },
      { role: 'tool', tool_call_id: 'toolu_A', content: 'ok' },
      { role: 'tool', tool_call_id: 'toolu_ORPHELIN', content: 'perdu' },
    ])

    const ids = msgs[2].content.map((c: any) => c.tool_use_id)
    expect(ids).toEqual(['toolu_A'])
  })

  it('garde les appels paralleles distincts', () => {
    // La reparation ne doit pas devenir une mutilation : quatre outils
    // appeles en parallele donnent bien quatre resultats.
    const msgs = buildAnthropicMessages([
      { role: 'user', content: 'lis tout' },
      {
        role: 'assistant',
        content: '',
        tool_calls: ['A', 'B', 'C', 'D'].map((n) => appelOutil(`toolu_${n}`)),
      },
      ...['A', 'B', 'C', 'D'].map((n) => ({
        role: 'tool',
        tool_call_id: `toolu_${n}`,
        content: `contenu ${n}`,
      })),
    ])

    expect(msgs[2].content).toHaveLength(4)
    expect(msgs[2].content.map((c: any) => c.tool_use_id)).toEqual([
      'toolu_A',
      'toolu_B',
      'toolu_C',
      'toolu_D',
    ])
  })

  it('ne produit pas de message vide', () => {
    // Un message utilisateur sans contenu est refuse lui aussi : si tous les
    // resultats sont ecartes, il ne doit rester aucun message.
    const msgs = buildAnthropicMessages([
      { role: 'user', content: 'bonjour' },
      { role: 'assistant', content: 'je reflechis' },
      { role: 'tool', tool_call_id: 'toolu_PERDU', content: 'sans appel' },
    ])

    expect(msgs).toHaveLength(2)
    expect(msgs.every((m: any) => m.content !== '' && m.content?.length > 0)).toBe(true)
  })

  it('supporte un message assistant dont le contenu est une chaine', () => {
    // Le message precedent n'est pas toujours un tableau de blocs : lire
    // ses tool_use sans verifier ferait tomber la requete sur un TypeError,
    // soit une panne pire que celle qu'on corrige.
    expect(() =>
      buildAnthropicMessages([
        { role: 'user', content: 'salut' },
        { role: 'assistant', content: 'texte simple' },
        { role: 'tool', tool_call_id: 'toolu_A', content: 'x' },
      ]),
    ).not.toThrow()
  })
})

describe('buildAnthropicBody — parametres d echantillonnage', () => {
  /*
   * Observe en production le 19 novembre, depuis le CLI 0.1.8 :
   *
   *   400 invalid_request_error: `temperature` is deprecated for this model.
   *
   * Anthropic a retire ces parametres de ses modeles recents. Or la
   * configuration livree pose `temperature: 0` sur chaque modele, et le
   * proxy la transmettait telle quelle : toute conversation avec Claude
   * echouait, sur les trois clients a la fois.
   *
   * La correction est d'une ligne et se defait d'une ligne — d'ou ces
   * tests. Ils fixent aussi la frontiere : ce qu'on retire pour Anthropic
   * ne doit pas l'etre partout, Gemini acceptant toujours `temperature`.
   */
  const requeteClient = {
    messages: [{ role: 'user', content: 'bonjour' }],
    temperature: 0,
    top_p: 0.9,
    max_tokens: 2048,
  }

  it('ne transmet jamais temperature ni top_p', () => {
    const corps = buildAnthropicBody(requeteClient, 'claude-sonnet-5-5')

    expect(corps.temperature).toBeUndefined()
    expect(corps.top_p).toBeUndefined()
  })

  it('transmet bien le reste', () => {
    // La protection ne doit pas devenir une amputation.
    const corps = buildAnthropicBody(requeteClient, 'claude-sonnet-5-5')

    expect(corps.model).toBe('claude-sonnet-5-5')
    expect(corps.max_tokens).toBe(2048)
    expect(corps.messages).toHaveLength(1)
  })

  it('traduit les outils au format Anthropic', () => {
    const corps = buildAnthropicBody(
      {
        ...requeteClient,
        tools: [
          {
            function: {
              name: 'readFile',
              description: 'Lit un fichier',
              parameters: { type: 'object', properties: { path: { type: 'string' } } },
            },
          },
        ],
        tool_choice: 'auto',
      },
      'claude-sonnet-5-5',
    )

    expect(corps.tools[0].name).toBe('readFile')
    expect(corps.tools[0].input_schema.properties.path.type).toBe('string')
    expect(corps.tool_choice).toEqual({ type: 'auto' })
    // Et toujours pas de temperature, meme avec des outils.
    expect(corps.temperature).toBeUndefined()
  })
})

describe('identifiants d\'appels venus d\'un autre fournisseur', () => {
  it('rend un identifiant invalide acceptable, le meme pour l\'appel et son resultat', async () => {
    const { buildAnthropicBody, idPourAnthropic } = await import('./anthropicMessages')
    const body = buildAnthropicBody(
      {
        max_tokens: 100,
        messages: [
          { role: 'user', content: 'go' },
          {
            role: 'assistant',
            content: '',
            tool_calls: [
              { id: 'functions.edit:3', type: 'function', function: { name: 'edit', arguments: '{}' } },
              { id: 'functions.edit_3', type: 'function', function: { name: '', arguments: '{}' } },
            ],
          },
          { role: 'tool', tool_call_id: 'functions.edit:3', content: 'ok' },
          { role: 'tool', tool_call_id: 'functions.edit_3', content: 'ok' },
        ],
      },
      'claude-x',
    )
    const appels = body.messages[1].content.filter((c: any) => c.type === 'tool_use')
    const resultats = body.messages[2].content
    for (const a of appels) expect(a.id).toMatch(/^[a-zA-Z0-9_-]+$/)
    expect(appels[0].id).not.toBe(appels[1].id)
    expect(resultats.map((r: any) => r.tool_use_id)).toEqual(appels.map((a: any) => a.id))
    expect(appels[1].name).toBe('unknown_tool')
    expect(idPourAnthropic('toolu_abc-1')).toBe('toolu_abc-1')
  })
})

describe('appels sans resultat', () => {
  const ids = (m: any) => m.content.map((p: any) => p.id ?? p.tool_use_id)

  it("relie un appel sans identifiant a son resultat (cas toolu_45h)", () => {
    const out = buildAnthropicMessages([
      { role: 'user', content: 'go' },
      { role: 'assistant', content: '', tool_calls: [
        { id: '', type: 'function', function: { name: '', arguments: '{}' } },
        { id: 'call_ok', type: 'function', function: { name: 'read', arguments: '{}' } },
      ] },
      { role: 'tool', tool_call_id: '', content: 'Tool not found' },
      { role: 'tool', tool_call_id: 'call_ok', content: 'contenu' },
      { role: 'user', content: 'suite' },
    ])
    expect(ids(out[2])).toEqual(ids(out[1]))
    expect(new Set(ids(out[1])).size).toBe(2)
  })

  it('ajoute un resultat aux appels jamais repondus', () => {
    const out = buildAnthropicMessages([
      { role: 'user', content: 'go' },
      { role: 'assistant', content: '', tool_calls: [
        { id: 'a', type: 'function', function: { name: 'x', arguments: '{}' } },
        { id: 'b', type: 'function', function: { name: 'y', arguments: '{}' } },
      ] },
      { role: 'tool', tool_call_id: 'a', content: 'ok' },
      { role: 'user', content: 'suite' },
    ])
    expect(ids(out[2])).toEqual(['a', 'b'])
    expect(out[3].role).toBe('user')
  })

  it('retire un resultat sans appel', () => {
    const out = buildAnthropicMessages([
      { role: 'user', content: 'go' },
      { role: 'assistant', content: '', tool_calls: [
        { id: 'a', type: 'function', function: { name: 'x', arguments: '{}' } },
      ] },
      { role: 'tool', tool_call_id: 'a', content: 'ok' },
      { role: 'tool', tool_call_id: 'fantome', content: '?' },
    ])
    expect(ids(out[2])).toEqual(['a'])
  })
})

describe('dernier message assistant', () => {
  it('retire l’espace final refusé par Anthropic', () => {
    const r = buildAnthropicMessages([
      { role: 'user', content: 'Bonjour' },
      { role: 'assistant', content: 'Je commence \n' },
    ])
    expect(r[r.length - 1]).toEqual({ role: 'assistant', content: 'Je commence' })
  })
  it('retire un dernier message assistant fait seulement d’espaces', () => {
    const r = buildAnthropicMessages([
      { role: 'user', content: 'Bonjour' },
      { role: 'assistant', content: '  \n' },
    ])
    expect(r).toHaveLength(1)
    expect(r[0].role).toBe('user')
  })
  it('ne touche pas aux espaces d’un message qui n’est pas le dernier', () => {
    const r = buildAnthropicMessages([
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'b ' },
      { role: 'user', content: 'c' },
    ])
    expect(JSON.stringify(r[1].content)).toContain('b ')
  })
})
