import { describe, expect, it } from 'vitest'
import { effacerBalisageHistorique, filtrerFlux, langueProbable, lireAppels, nettoyerReponse, NOTE_SANS_OUTILS, prevenirSansOutils, typesDesOutils } from './appels-dsml'

// Texte exact vu par un utilisateur le 12 decembre 2026.
const VU =
  '<｜｜DSML｜｜ calls>\n<｜｜DSML｜｜ invoke name="read_file">\n' +
  '<｜｜DSML｜｜ parameter name="filepath" string="true">app/dashboard/layout.tsx</｜｜DSML｜｜ parameter>\n' +
  '</｜｜DSML｜｜ invoke>\n</｜｜DSML｜｜ calls>'
const OUTILS = new Set(['read_file', 'ls'])
const AUCUN = new Set<string>()

async function passer(textes: string[], outils: Set<string>, octets = 0, types?: ReturnType<typeof typesDesOutils>) {
  const base = { id: 'x', model: 'm', created: 1 }
  const lignes = [
    ...textes.map((content) => ({ ...base, choices: [{ index: 0, delta: { content }, finish_reason: null }] })),
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
    { ...base, choices: [], usage: { prompt_tokens: 3 } },
  ].map((j) => `data: ${JSON.stringify(j)}\n\n`)
  const brut = new TextEncoder().encode(lignes.join('') + 'data: [DONE]\n\n')
  const pas = octets || brut.length
  const flux = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < brut.length; i += pas) c.enqueue(brut.slice(i, i + pas))
      c.close()
    },
  })
  const sortie = await new Response(filtrerFlux(flux, outils, types)).text()
  const json = sortie
    .split('\n')
    .filter((l) => l.startsWith('data: {'))
    .map((l) => JSON.parse(l.slice(6)))
  const choix = json.map((j) => j.choices[0]).filter(Boolean)
  return {
    sortie,
    entree: new TextDecoder().decode(brut),
    texte: choix.map((c) => c.delta.content ?? '').join(''),
    appels: choix.flatMap((c) => c.delta.tool_calls ?? []),
    fin: choix.map((c) => c.finish_reason).filter(Boolean),
    usage: json.some((j) => j.usage),
  }
}

describe('prevenirSansOutils', () => {
  const avecOutil = [
    { role: 'system', content: 'S' },
    { role: 'assistant', content: '', tool_calls: [{ id: 'a' }] },
    { role: 'tool', tool_call_id: 'a', content: 'r' },
    { role: 'user', content: 'q' },
  ]
  it('previent quand les outils ont disparu en cours de conversation', () => {
    const r = prevenirSansOutils(avecOutil, false)
    expect(r[0].content).toBe(`S\n\n${NOTE_SANS_OUTILS}`)
    expect(r.slice(1)).toEqual(avecOutil.slice(1))
    expect(avecOutil[0].content).toBe('S')
  })
  it('ne touche a rien avec des outils, ou sans appel passe', () => {
    expect(prevenirSansOutils(avecOutil, true)).toBe(avecOutil)
    const simple = [{ role: 'user', content: 'q' }]
    expect(prevenirSansOutils(simple, false)).toBe(simple)
  })
  it('cree le message systeme s il manque, et respecte un contenu en parties', () => {
    expect(prevenirSansOutils(avecOutil.slice(1), false)[0]).toEqual({ role: 'system', content: NOTE_SANS_OUTILS })
    const parties = [{ role: 'system', content: [{ type: 'text', text: 'S' }] }, ...avecOutil.slice(1)]
    expect(prevenirSansOutils(parties, false)[0].content).toHaveLength(2)
  })
})

describe('filtrerFlux', () => {
  it('laisse un flux normal intact, a l octet pres', async () => {
    const r = await passer(['Bonjour ', 'a < b et <div> ', 'fin'], AUCUN)
    expect(r.sortie).toBe(r.entree)
  })
  it('un chevron en fin de morceau n est pas perdu', async () => {
    expect((await passer(['a <', 'div>', ' b <'], AUCUN)).texte).toBe('a <div> b <')
  })
  it('ne montre jamais le balisage, meme coupe n importe ou', async () => {
    for (const n of [1, 2, 5, 17]) {
      const morceaux = VU.match(new RegExp(`[\\s\\S]{1,${n}}`, 'g'))!
      const r = await passer(['\n\n', ...morceaux], AUCUN, 7)
      expect(r.texte).not.toContain('DSML')
      expect(r.texte).toContain('Agent mode')
      expect(r.appels).toEqual([])
      expect(r.fin).toEqual(['stop'])
      expect(r.usage).toBe(true)
    }
  })
  it('en mode agent, en refait un vrai appel d outil', async () => {
    const r = await passer(['Je lis le fichier.\n', ...VU.match(/[\s\S]{1,4}/g)!], OUTILS)
    expect(r.texte).toBe('Je lis le fichier.\n')
    expect(r.appels).toHaveLength(1)
    expect(r.appels[0].function).toEqual({
      name: 'read_file',
      arguments: '{"filepath":"app/dashboard/layout.tsx"}',
    })
    expect(r.fin).toEqual(['tool_calls'])
  })
  it('garde le texte deja ecrit, sans message de repli', async () => {
    expect((await passer(['Voici. ', VU], AUCUN)).texte).toBe('Voici. ')
  })
})

describe('lireAppels', () => {
  it('refuse un bloc coupe, un outil inconnu ou une suite inattendue', () => {
    expect(lireAppels(VU.slice(0, -30), OUTILS)).toBeNull()
    expect(lireAppels(VU, new Set(['ls']))).toBeNull()
    expect(lireAppels(VU + ' et voila', OUTILS)).toBeNull()
  })
  it('lit plusieurs appels et les valeurs qui ne sont pas du texte', () => {
    const b =
      '<｜DSML｜function_calls><｜DSML｜invoke name="ls"><｜DSML｜parameter name="recursive" string="false">true</｜DSML｜parameter></｜DSML｜invoke>' +
      '<｜DSML｜invoke name="read_file"><｜DSML｜parameter name="filepath" string="true">a < b.ts</｜DSML｜parameter></｜DSML｜invoke></｜DSML｜function_calls>'
    expect(lireAppels(b, OUTILS)).toEqual([
      { name: 'ls', arguments: '{"recursive":true}' },
      { name: 'read_file', arguments: '{"filepath":"a < b.ts"}' },
    ])
  })
})

describe('nettoyerReponse', () => {
  it('traite aussi une reponse recue d un bloc', () => {
    const json = () => ({ choices: [{ message: { content: `\n\n${VU}` } as any, finish_reason: 'stop' }] })
    const sans = json()
    nettoyerReponse(sans, AUCUN)
    expect(sans.choices[0].message.content).toContain('Agent mode')
    const avec = json()
    nettoyerReponse(avec, OUTILS)
    expect(avec.choices[0].message.tool_calls[0].function.name).toBe('read_file')
    expect(avec.choices[0].finish_reason).toBe('tool_calls')
  })
})

// Texte vu le 18 decembre 2026 (repli de Claude Sonnet), raccourci.
const CONTENU = '"use client";\n\nexport function ProductsView() {\n  return <aside className="flex">{1 < 2}</aside>;\n}'
const XML =
  '<tool_call>create_new_file<arg_key>contents</arg_key><arg_value>' + CONTENU +
  '</arg_value><arg_key>filepath</arg_key><arg_value>components/products-view.tsx</arg_value></tool_call>'
const TOOLS = [
  { type: 'function', function: { name: 'create_new_file', parameters: { properties: { filepath: { type: 'string' }, contents: { type: 'string' } } } } },
  { type: 'function', function: { name: 'read_file_range', parameters: { properties: { filepath: { type: 'string' }, startLine: { type: 'number' } } } } },
]
const OUTILS_XML = new Set(['create_new_file', 'read_file_range'])

describe('balisage <tool_call> (GLM et autres)', () => {
  it('le cas vu : devient un vrai appel, rien du balisage a l ecran, meme coupe partout', async () => {
    for (const n of [1, 3, 11, 64]) {
      const morceaux = XML.match(new RegExp(`[\\s\\S]{1,${n}}`, 'g'))!
      const r = await passer(['Étapes 6-7 : je crée le composant.', ...morceaux], OUTILS_XML, 9, typesDesOutils(TOOLS))
      expect(r.texte).toBe('Étapes 6-7 : je crée le composant.')
      expect(r.appels).toHaveLength(1)
      expect(r.appels[0].function.name).toBe('create_new_file')
      expect(JSON.parse(r.appels[0].function.arguments)).toEqual({ contents: CONTENU, filepath: 'components/products-view.tsx' })
      expect(r.fin).toEqual(['tool_calls'])
    }
  })
  it('plusieurs appels, et les nombres relus selon le type declare', () => {
    const bloc = '<tool_call>read_file_range<arg_key>filepath</arg_key><arg_value>42</arg_value><arg_key>startLine</arg_key><arg_value>10</arg_value></tool_call>\n' + XML
    const a = lireAppels(bloc, OUTILS_XML, typesDesOutils(TOOLS))!
    expect(a.map((x) => x.name)).toEqual(['read_file_range', 'create_new_file'])
    expect(JSON.parse(a[0].arguments)).toEqual({ filepath: '42', startLine: 10 })
  })
  it('outil inconnu, ou bloc incomplet : aucun appel invente', () => {
    expect(lireAppels(XML.replace(/create_new_file/, 'rm_rf'), OUTILS_XML)).toBeNull()
    expect(lireAppels(XML.slice(0, -12), OUTILS_XML)).toBeNull()
    expect(lireAppels(XML + ' et voila', OUTILS_XML)).toBeNull()
  })
  it('du code qui contient <table> ou <tool passe intact', async () => {
    const r = await passer(['<t', 'able> et <tool', 'tip> et <to'], OUTILS_XML)
    expect(r.texte).toBe('<table> et <tooltip> et <to')
    expect(r.appels).toEqual([])
  })
  it('reponse non diffusee : meme traitement', () => {
    const json: any = { choices: [{ message: { content: 'Je crée.' + XML }, finish_reason: 'stop' }] }
    nettoyerReponse(json, OUTILS_XML, typesDesOutils(TOOLS))
    expect(json.choices[0].message.content).toBe('Je crée.')
    expect(json.choices[0].message.tool_calls[0].function.name).toBe('create_new_file')
    expect(json.choices[0].finish_reason).toBe('tool_calls')
  })
})

describe('suite du 18 decembre : historique, variante JSON, message unique', () => {
  it('efface le balisage des anciens messages, garde le texte avant', () => {
    const m = [
      { role: 'user', content: 'crée le composant' },
      { role: 'assistant', content: 'Je crée le composant.' + XML },
      { role: 'assistant', content: XML },
      { role: 'assistant', content: 'Rien à effacer' },
    ]
    const r = effacerBalisageHistorique(m)
    expect(r[1].content).toBe('Je crée le composant.')
    expect(r[2].content).toBe('…')
    expect(r[3]).toBe(m[3])
    expect(JSON.stringify(r)).not.toContain('tool_call')
    const propre = [{ role: 'user', content: 'x' }]
    expect(effacerBalisageHistorique(propre)).toBe(propre)
  })
  it('lit la variante JSON', () => {
    const bloc = '<tool_call>\n{"name": "read_file_range", "arguments": {"filepath": "a.ts", "startLine": 3}}\n</tool_call>'
    const a = lireAppels(bloc, OUTILS_XML)!
    expect(a[0].name).toBe('read_file_range')
    expect(JSON.parse(a[0].arguments)).toEqual({ filepath: 'a.ts', startLine: 3 })
  })
  it('action coupee en agent : un seul message, dans la langue, sans balisage', async () => {
    const coupe = XML.slice(0, 200)
    const r = await passer(['Je crée le fichier.', coupe], OUTILS_XML, 0, undefined)
    expect(r.texte).not.toContain('tool_call')
    expect(r.appels).toEqual([])
    const fr = await new Response(
      filtrerFlux(
        new Response(
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: 'Je crée.' + coupe }, finish_reason: null }] })}\n\n` +
            `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'length' }] })}\n\ndata: [DONE]\n\n`,
        ).body!,
        OUTILS_XML,
        undefined,
        'fr',
      ),
    ).text()
    const texte = fr
      .split('\n')
      .filter((l) => l.startsWith('data: {'))
      .map((l) => JSON.parse(l.slice(6)).choices[0]?.delta?.content ?? '')
      .join('')
    expect(texte).toContain("rien n'a été modifié")
    expect(texte.match(/rien n'a été modifié/g)).toHaveLength(1)
    expect(texte).not.toContain('Agent mode')
  })
  it('devine la langue', () => {
    expect(langueProbable('bonjour, crée le fichier pour moi')).toBe('fr')
    expect(langueProbable('please create the file for me')).toBe('en')
  })
})
