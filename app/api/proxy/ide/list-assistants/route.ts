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
import { type PlanId } from '@/lib/models'
import { APP_URL } from '@/lib/appUrl'

export const runtime = 'nodejs'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const BASE_URL = APP_URL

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
  ) {
    const capabilities = vision ? ['tool_use', 'image_input'] : ['tool_use']
    return { name, model, provider, apiBase, apiKey: token, capabilities, roles }
  }

  // Seul modèle avec une route FIM côté serveur → seul porteur du rôle
  // autocomplete.
  const deepseek    = m('DeepSeek Flash',   'deepseek-chat', false, 'openai', FIM_ROLES)
  const geminiFlash = m('Gemini 3.8 Flash', 'gemini-flash',    true)
  const geminiPro   = m('Gemini 3.1 Pro',   'gemini-pro',      true)
  const haiku       = m('Claude Haiku 5.5',  'claude-haiku',    true)
  const sonnet      = m('Claude Sonnet 5.5', 'claude-sonnet',   true)
  const opus        = m('Claude Opus 5.5',   'claude-opus',     true)
  // Servi par OpenRouter. Un million de jetons de contexte pour un vingtieme
  // du prix de Gemini Flash — c'est sa raison d'etre dans le catalogue. Pas
  // de vision.
  const glm         = m('GLM 5.3 Flash',     'glm-flash',       false)
  // Second gros contexte : repli si GLM tombe.
  const qwen        = m('Qwen 3.7 Flash',    'qwen-flash',      false)
  // Poids ouverts : un modele OpenAI sans envoyer le code a OpenAI.
  const gptOss      = m('GPT-OSS 120B',      'gpt-oss',         false)

  // Tous les modèles sont toujours visibles et sélectionnables, quel que soit
  // le plan : selectBestModel() (lib/models.ts, appelé par
  // /v1/chat/completions) vérifie déjà côté serveur si le modèle choisi fait
  // partie du plan de l'utilisateur et bascule silencieusement vers le
  // meilleur modèle disponible sinon (voir preferredModel dans ce fichier).
  // Cacher certains modèles ici créait une seconde barrière redondante,
  // contraire à l'intention d'origine : liste ouverte, restriction à
  // l'usage. Seul l'ORDRE (donc le modèle proposé par défaut) varie selon le
  // plan, pas la liste elle-même.
  switch (plan) {
    case 'starter':
      // Haiku 5.5 par défaut : multiplicateur ×1, donc 4x moins de crédits
      // par jeton que Gemini Flash, pour un modèle plus fort sur le code.
      return { models: [haiku, sonnet, geminiPro, geminiFlash, deepseek, opus, glm, qwen, gptOss], autocomplete: deepseek }
    case 'pro':
      // Claude Sonnet par défaut (excellent pour l'agent / le code)
      return { models: [sonnet, geminiPro, haiku, geminiFlash, deepseek, opus, glm, qwen, gptOss], autocomplete: deepseek }
    case 'business':
      // Claude Sonnet par défaut ; Opus disponible pour le maximum
      return { models: [sonnet, opus, geminiPro, haiku, geminiFlash, deepseek, glm, qwen, gptOss], autocomplete: deepseek }
    case 'enterprise':
      // Claude Sonnet par défaut ; Opus disponible pour le maximum
      return { models: [sonnet, opus, geminiPro, haiku, geminiFlash, deepseek, glm, qwen, gptOss], autocomplete: deepseek }
    default: // free
      // Haiku 5.5 par défaut : le moins cher du catalogue (×1) et le plus
      // convaincant en première impression. Le quota gratuit dure 4x plus
      // longtemps qu'avec Gemini Flash.
      return { models: [haiku, deepseek, geminiFlash, sonnet, geminiPro, opus, glm, qwen, gptOss], autocomplete: deepseek }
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
     * Volontairement absent : `codebase`. Il exige un modele d'embeddings
     * dans cette meme liste et declenche l'indexation du depot de chaque
     * utilisateur — un cout et un changement de comportement qui se
     * decident a part.
     */
    const context = [
      { provider: 'folder' },
      { provider: 'web' },
      { provider: 'open' },
      { provider: 'url' },
      { provider: 'search' },
      { provider: 'tree' },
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
        m.roles.map(r => `      - ${r}`).join('\n')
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
