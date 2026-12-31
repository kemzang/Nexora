/**
 * Returns the assistant config consumed by the Nexora extension's PlatformProfileLoader.
 * The response shape MUST match what ControlPlaneClient.listAssistants() expects:
 *
 *   { configResult: { config: AssistantUnrolled; errors: [] }; ownerSlug; packageSlug; iconUrl; rawYaml }[]
 *
 * Any deviation from this shape causes the extension to silently load no cloud models.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyToken } from '@/lib/auth-verify'
import { getModelsForPlan, MODELS, type ModelId, type PlanId } from '@/lib/models'
import { APP_URL } from '@/lib/appUrl'

export const runtime = 'nodejs'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const BASE_URL = APP_URL

/** Plus grande fenetre de contexte annoncee a l'extension, en jetons. */
const FENETRE_MAX_SERVIE = 128_000

// Each model entry becomes a ModelConfig (AssistantUnrolled.models[]).
// provider: 'openai' covers all OpenAI-compatible APIs (DeepSeek, etc.).
function buildModels(plan: PlanId, token: string) {
  // L'extension (client OpenAI-compatible) fait apiBase + "/chat/completions"
  // - il manquait le segment "v1" (la vraie route est
  // app/api/proxy/model-proxy/v1/chat/completions/route.ts), donc chaque
  // appel tombait sur le 404 HTML de Next.js au lieu du JSON attendu (d'où
  // "Unexpected token '<'" côté extension - jamais un JSON valide, quel que
  // soit le modèle). Un slash final éventuel sur NEXT_PUBLIC_APP_URL est
  // aussi retiré pour éviter un double "//" dans l'URL finale.
  const apiBase = `${BASE_URL.replace(/\/$/, '')}/api/proxy/model-proxy/v1`

  // capabilities est un TABLEAU de chaînes dans le schéma Zod de
  // @continuedev/config-yaml (modelCapabilitySchema.array()) - un objet
  // { uploadImage: true } y échouait avec "Expected array, received object",
  // erreur FATALE qui invalidait tout le config (donc TOUS les modèles,
  // quel que soit celui sélectionné - c'est le bug "No chat model selected"
  // persistant peu importe le choix). tool_use pour tous : sans elle,
  // modelSupportsNativeTools retombe sur la détection par provider, qui
  // échoue pour un modèle non-OpenAI servi en API compatible (deepseek-chat
  // perdait les appels d'outils natifs). image_input en plus pour la vision.
  // `roles` DOIT être explicite. Sans lui, loadYaml.ts applique
  // `defaultModelRoles = ["chat", "summarize", "apply", "edit"]` — qui ne
  // contient PAS "autocomplete". Aucun modèle ne portait donc ce rôle,
  // `selectedModelByRole.autocomplete` restait vide et l'autocomplétion
  // retombait sur le modèle de chat (gemini-flash en Free) : elle appelait
  // alors /v1/completions avec un modèle sans route FIM → HTTP 400
  // « FIM not supported for model "gemini-flash" ». Seul deepseek-chat a une
  // route FIM (voir FIM_ROUTES dans v1/completions/route.ts), donc lui seul
  // porte le rôle autocomplete. À noter : `tabAutocompleteModel` plus bas est
  // un champ de l'ère config.json, totalement ignoré par le chargeur YAML —
  // il ne pouvait pas jouer ce rôle.
  const CHAT_ROLES = ['chat', 'edit', 'apply', 'summarize']
  const FIM_ROLES = [...CHAT_ROLES, 'autocomplete']

  function m(
    name: string,
    model: string,
    vision = false,
    provider = 'openai',
    roles: string[] = CHAT_ROLES,
    contextWindow = FENETRE_MAX_SERVIE,
  ) {
    const capabilities = vision ? ['tool_use', 'image_input'] : ['tool_use']
    // Sans cette taille, l'extension ne reconnait pas nos identifiants
    // (`claude-haiku` n'est pas un nom officiel) et retombe sur 32 768 jetons :
    // elle resumait la conversation des 65 000 caracteres, et coupait les
    // vieux messages sur des modeles qui en acceptent trente fois plus.
    // Plafonnee : remplir une fenetre de 1 M a chaque tour viderait les
    // credits de l'utilisateur.
    const contextLength = Math.min(contextWindow, FENETRE_MAX_SERVIE)
    return {
      name,
      model,
      provider,
      apiBase,
      apiKey: token,
      capabilities,
      roles,
      defaultCompletionOptions: { contextLength },
    }
  }

  /*
   * La liste vient du CATALOGUE, elle n'est plus recopiee ici.
   *
   * Les modeles etaient declares a la main dans ce fichier, puis ranges plan
   * par plan. Ajouter un modele dans `lib/models.ts` ne suffisait donc pas :
   * il fallait penser a le declarer ICI aussi, sinon il n'atteignait jamais
   * personne — les utilisateurs recoivent cette reponse, pas le catalogue.
   *
   * Desormais tout modele du catalogue est servi. Seul l'ORDRE reste ecrit a
   * la main, parce qu'il porte une decision : le premier de la liste est le
   * modele propose par defaut. Un modele absent de l'ordre d'un plan se range
   * a la fin, donc il apparait tout seul.
   */
  const FIM = new Set<ModelId>(['deepseek-chat'])

  function entree(id: ModelId) {
    const mod = MODELS[id]
    return m(
      mod.name,
      mod.id,
      mod.supportsVision,
      'openai',
      FIM.has(id) ? FIM_ROLES : CHAT_ROLES,
      // Haiku coute cinq fois plus au-dela de 100 000 jetons : on resume avant.
      Math.min(mod.contextWindow, mod.tarifLong?.auDela ?? Infinity),
    )
  }

  /**
   * Qui est propose en premier, selon le plan.
   *
   * ON NE SERT QUE LES MODELES DU PLAN.
   *
   * L'intention d'origine etait « liste ouverte, restriction a l'usage » :
   * tout montrer, et laisser `selectBestModel` basculer cote serveur. En
   * pratique ca donnait le pire des deux mondes.
   *
   * Un utilisateur starter voyait `claude-sonnet` en DEUXIEME position de
   * son sélecteur — un modele que son plan n'inclut pas. Il le choisissait,
   * le journal affichait `model: claude-sonnet`, et le serveur servait
   * silencieusement autre chose. Il croyait donc travailler sur Sonnet
   * alors qu'il etait sur Haiku, sans qu'aucun message ne le dise.
   *
   * Vu le 6 decembre 2026 : Bryan, sur starter, a demande pourquoi son
   * journal mentionnait claude-sonnet.
   *
   * Montrer un modele hors plan n'est une bonne idee que si on le MARQUE
   * comme tel. Tant que l'extension n'affiche pas cette distinction, le
   * moins trompeur est de ne proposer que ce qui est reellement servi.
   */
  const ORDRE: Record<string, ModelId[]> = {
    // Haiku d'abord : multiplicateur x1, donc quatre fois moins de credits par
    // jeton que Gemini Flash, pour un modele plus fort sur le code.
    // Ni Sonnet, ni Pro, ni Opus : le plan starter ne les inclut pas. Ils
    // y figuraient, en 2e, 3e et 6e position — d'ou la surprise de Bryan
    // en lisant « claude-sonnet » dans son journal.
    // Qwen Coder et Codestral juste apres Haiku : ce sont les deux modeles
    // specialises code du plan, et c'est ce que Starter vend. Haiku garde la
    // premiere place malgre son x1 contre x0,35 — il est le plus sur en
    // premiere impression, et selectBestModel ira chercher le moins cher
    // des que la question s'y prete.
    starter: [
      'deepseek-chat',
      'glm',
      'minimax-flash',
      'claude-haiku',
      'codestral',
      'gemini-flash',
      'glm-flash',
      'gpt-oss',
    ],
    // Sonnet d'abord : le meilleur rapport qualite/prix en mode agent.
    pro: ['claude-sonnet', 'gemini-pro', 'claude-haiku', 'gemini-flash', 'deepseek-chat', 'claude-opus'],
    business: ['claude-sonnet', 'claude-opus', 'gemini-pro', 'claude-haiku', 'gemini-flash', 'deepseek-chat'],
    enterprise: ['claude-sonnet', 'claude-opus', 'gemini-pro', 'claude-haiku', 'gemini-flash', 'deepseek-chat'],
    // Haiku d'abord aussi : le moins cher du catalogue et le plus convaincant
    // en premiere impression. Le quota gratuit dure quatre fois plus longtemps
    // qu'avec Gemini Flash.
    // DeepSeek d'abord (18 decembre 2026) : le seul modele mesure a ~95 % sur
    // le banc, et Claude est coupe jusqu'au 1er janvier. Haiku passait en
    // tete et repliait aussitot.
    free: ['deepseek-chat', 'glm', 'minimax-flash', 'claude-haiku', 'glm-flash'],
  }

  // Le plan fait foi. Un identifiant de l'ORDRE absent du plan est une
  // incoherence de configuration, pas une offre : on l'ecarte.
  const autorises = new Set(getModelsForPlan(plan))
  const tete = (ORDRE[plan] ?? ORDRE.free).filter((id) => autorises.has(id))
  const reste = (Object.keys(MODELS) as ModelId[]).filter(
    (id) => autorises.has(id) && !tete.includes(id),
  )

  return {
    models: [...tete, ...reste].map(entree),
    autocomplete: entree('deepseek-chat'),
  }
}

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const token = authHeader.split(' ')[1]
    const userId = await verifyToken(token)
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: subscription } = await supabase
      .from('user_subscriptions')
      .select('subscription_plans!inner(slug)')
      .eq('user_id', userId)
      .eq('status', 'active')
      // Exclut les abonnements expirés (forfaits test 7/14j, ou tout plan échu).
      .gt('current_period_end', new Date().toISOString())
      .maybeSingle()

    const plan = ((subscription?.subscription_plans as { slug?: string } | null)?.slug ?? 'free') as PlanId
    const { models, autocomplete } = buildModels(plan, token)

    /*
     * Ce que l'utilisateur peut invoquer avec `@`.
     *
     * Huit fournisseurs sont charges d'office par le coeur (file,
     * currentFile, diff, git, terminal, problems, rules, symbol). Les
     * autres restent invisibles tant qu'ils ne sont pas declares ici.
     *
     * Ce champ valait `[]`. Or c'est CETTE route qui sert la configuration
     * a tous les utilisateurs connectes : `core/config/default.ts` declare
     * bien sept fournisseurs, mais il ne vaut que pour le profil local, que
     * personne n'utilise en production. Autrement dit, personne n'a jamais
     * vu `@web` — dont la cle Tavily est payee et le point d'entree
     * (/api/proxy/web) deploye depuis des semaines.
     *
     * `codebase` ajoute le 17 decembre 2026. Il etait ecarte au motif
     * qu'il exigerait un modele d'embeddings servi ici et declencherait
     * l'indexation : c'etait inexact. Dans VS Code, le moteur ajoute
     * lui-meme un modele local (transformers.js) et indexe deja chaque
     * depot, sans rien couter au serveur. Dans IntelliJ, faute de modele
     * local, il cherche par mots-cles seulement. Le seul cout : les
     * passages joints a la question (quelques milliers de jetons, et
     * seulement quand l'utilisateur tape @codebase), decomptes de ses
     * credits comme le reste.
     */
    const context = [
      { provider: 'folder' },
      { provider: 'web' },
      { provider: 'open' },
      { provider: 'url' },
      { provider: 'search' },
      { provider: 'tree' },
      { provider: 'codebase' },
    ]

    // AssistantUnrolled shape expected by PlatformProfileLoader
    const assistantConfig = {
      name: 'Nexora AI',
      version: '1.0.0',
      schema: 'v1',
      models,
      tabAutocompleteModel: autocomplete,
      context,
    }

    const rawYaml = [
      `name: Nexora AI`,
      `version: 1.0.0`,
      `schema: v1`,
      `models:`,
      ...models.map(m =>
        `  - name: ${m.name}\n    model: ${m.model}\n    provider: ${m.provider}\n    apiBase: ${m.apiBase}` +
        `\n    capabilities:\n` +
        m.capabilities.map(c => `      - ${c}`).join('\n') +
        // Les rôles apparaissent aussi dans le YAML affiché, sinon ce que voit
        // l'utilisateur ne correspond pas à la config réellement appliquée.
        `\n    roles:\n` +
        m.roles.map(r => `      - ${r}`).join('\n') +
        `\n    defaultCompletionOptions:\n      contextLength: ${m.defaultCompletionOptions.contextLength}`
      ),
      `context:`,
      ...context.map(c => `  - provider: ${c.provider}`),
    ].join('\n')

    // Return the shape that ControlPlaneClient.listAssistants() destructures
    return NextResponse.json([
      {
        configResult: {
          config: assistantConfig,
          errors: [],
        },
        ownerSlug: 'nexora',
        packageSlug: 'nexora-assistant',
        iconUrl: null,
        rawYaml,
      },
    ])
  } catch (err) {
    console.error('[list-assistants] error:', err)
    return NextResponse.json({ error: 'Erreur serveur interne' }, { status: 500 })
  }
}
