export type ModelId = 'deepseek-chat' | 'gemini-flash' | 'gemini-pro' | 'claude-haiku' | 'claude-sonnet' | 'claude-opus' | 'glm-flash' | 'glm' | 'minimax-flash' | 'gpt-oss' | 'codestral' | 'gemini-hydrogen' | 'gemini-neon' | 'gemini-carbon' | 'claude-fable'

export type PlanId = 'free' | 'starter' | 'pro' | 'business' | 'enterprise'

export interface AIModel {
  id: ModelId
  name: string
  provider: string
  apiIdentifier: string
  apiBaseUrl: string
  inputCostPer1K: number
  outputCostPer1K: number
  contextWindow: number
  /**
   * Jetons de SORTIE que le fournisseur accepte au maximum.
   *
   * Sans cette borne, le plafond par plan s'appliquait a tous les modeles
   * sans distinction. Cale sur le plus bride, il coupait tous les autres :
   * un utilisateur sur GLM Flash, qui accepte 943 718 jetons, etait arrete
   * a 4 096.
   *
   * Les valeurs OpenRouter ont ete RELEVEES le 6 decembre 2026 sur
   * `top_provider.max_completion_tokens`. Les trois autres fournisseurs
   * n'exposent pas de catalogue public equivalent : leurs valeurs viennent
   * de la documentation, et restent a confirmer par un appel reel.
   *
   * A reverifier quand un modele change de version — ces limites bougent.
   */
  maxOutput: number
  capability: number
  sortOrder: number
  supportsVision: boolean
  /**
   * Cout relatif en credits. DeepSeek V3 (1.25x) sert de reference.
   *
   * Les valeurs sont calees sur le cout reel d'appel, pas choisies a la main :
   * a ces multiplicateurs, un million de credits coute ~0.349$ quel que soit le
   * modele. Les precedentes penalisaient Claude d'un facteur 4 a 5 — Opus etait
   * a 375 pour un cout equivalent a 77 — ce qui ne rapportait rien et reduisait
   * un plan Pro a cinq echanges en mode agent sur Sonnet.
   *
   * A recalculer si les tarifs des fournisseurs bougent : le rapport entre
   * multiplicateurs doit suivre le rapport entre prix d'API.
   */
  creditMultiplier: number
  /**
   * Tarif majore des longues demandes : au-dela de `auDela` jetons d'entree
   * (cache compris), TOUTE la requete coute `facteur` fois plus cher.
   */
  tarifLong?: { auDela: number; facteur: number }
}

export interface Plan {
  id: PlanId
  name: string
  nameFr: string
  price: number
  priceLabel: string
  tokensPerMonth: number
  maxRequestsPerDay: number
  // Appels /api/proxy/web (recherche) et /api/proxy/crawl (crawl) autorisés
  // par mois — Tavily facture au call, pas au token, donc distinct de
  // tokensPerMonth. Voir lib/quota.ts. 99999 = illimité (Enterprise).
  webSearchesPerMonth: number
  webCrawlsPerMonth: number
  // Nombre max de personnes dans une session de collaboration (propriétaire
  // inclus). 99999 = illimité (Enterprise).
  maxCollaborators: number
  // Durée de l'abonnement en jours. Absent = mensuel (≈30j). Utilisé pour les
  // forfaits test (7j / 14j).
  models: ModelId[]
  features: string[]
  popular?: boolean
  // Forfait de test temporaire (à désactiver après les tests).
}

interface ComplexMessage {
  content?: string
  role?: string
}

const GREETING_PATTERNS = /^(salut|bonjour|bonsoir|coucou|hello|hi|hey|merci|oui|non|ok|okay|d'accord|super|parfait)\b/i
const CODE_PATTERNS = /```|\b(function|class|import\s|export\s|const\s+\w+\s*=\s*\(|=>|interface\s|type\s|async\s|await\s|Promise|new\s+\w+\(|\.map\(|\.filter\(|\.reduce\()/
/**
 * Verbes de conception : refonte, architecture, migration, conception de
 * systeme. Ce sont eux qui justifient un modele plus capable, bien plus que
 * la longueur du message.
 */
const DEEP_WORK_PATTERNS =
  /\b(refactor|refonte|reecri|rewrite|architectur|concev|conception|design\s+(a|the|un|une)|migrat|port(er|ing)\s+(vers|to)|optimis|debug|deboguer|diagnosti|pourquoi\s+(ca|cela|ce)|why\s+(does|is|are)|implement|mettre\s+en\s+place|plan(ifier)?\s|strateg|comparer?\s+les|trade-?off|securis|secure|vulnerab|performance|scalab|concurren|race\s+condition|deadlock|algorithm|complexit)\w*/i

const TECHNICAL_TERMS = /\b(refactor|architecture|optimis|pattern\s+[a-z]|algorithme|asynchrone|performances?|securit|design\s+pattern|scalabilit|deploiement|microservice|api\s+rest|graphql|middleware|endpoint|thread|mutex|deadlock|race\s+condition|compliquit|big\s*o|time\s*complexity|espace\s*complexit)\w*/gi
const COMPLEX_TERMS = /\b(architect|refactor|cache|cluster|load\s+balanc|index\s+compos|re-render|bundler|lazy\s+load|stream|webhook|orm|transaction|sharding|replicat|failover|container|docker|kubernetes|ci\/cd)\w*/gi

/**
 * Date a laquelle Google double le tarif de Gemini Flash (annonce officielle).
 * Sortie en constante pour que le test puisse la verifier sans la deviner.
 */
export const GEMINI_FLASH_DOUBLEMENT = Date.parse('2027-01-01T00:00:00Z')

export const MODELS: Record<ModelId, AIModel> = {
  'deepseek-chat': {
    id: 'deepseek-chat',
    name: 'DeepSeek Flash',
    provider: 'DeepSeek',
    apiIdentifier: 'deepseek-flash',
    apiBaseUrl: 'https://api.deepseek.com/v1/chat/completions',
    inputCostPer1K: 0.0003,
    outputCostPer1K: 0.0012,
    // 1 M chez DeepSeek (V4.1 Flash, page des prix lue le 18 decembre 2026).
    // L'ancien 64 000 venait de DeepSeek V3 : l'extension resumait la
    // conversation des ~50 000 jetons, soit une dizaine d'etapes sur un vrai
    // projet, et l'agent perdait le fil (banc Nexora_site, tache S02).
    // list-assistants plafonne de toute facon ce qu'il annonce a 128 000.
    contextWindow: 1048576,
    // 384K documente par DeepSeek (V4.1 Flash). 32 768 suffit : depuis le
    // 18 decembre il reflechit aussi en mode agent, et sa reflexion se compte
    // dans ce budget ; a 8 192 elle pouvait le manger avant la reponse. Le
    // plafond du plan (16 384 en gratuit) reste la borne effective.
    maxOutput: 32768,
    capability: 3,
    sortOrder: 1,
    supportsVision: false,
    // 1.25 et non 1 : a multiplicateur 1, un credit DeepSeek coute son prix
    // brut, sans marge. C'est le modele par defaut, donc le plus consomme, et
    // le seul sur lequel un quota epuise pouvait passer sous le cout — jusqu'a
    // -4$ sur un plan Business dont le client genere beaucoup de code. Les
    // modeles Claude, eux, sont facturees ~5x leur cout relatif et n'ont jamais
    // pose ce probleme. 1.25 couvre le pire cas calcule (1.18) avec une marge.
    creditMultiplier: 1.25,
  },
  'gemini-flash': {
    id: 'gemini-flash',
    name: 'Gemini 3.8 Flash',
    provider: 'Google',
    // gemini-2.0-flash a été arrêté par Google le 1er juin 2026 (404 sur
    // generateContent) - gemini-3.8-flash est le modèle Flash stable actuel.
    // Google double ce tarif le 1er janvier 2027. Le prix ET le multiplicateur
    // basculent ensemble a GEMINI_FLASH_DOUBLEMENT : les separer donnerait une
    // marge calculee sur un prix qu'on ne paie plus.
    apiIdentifier: 'gemini-3.8-flash',
    apiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    inputCostPer1K: Date.now() >= GEMINI_FLASH_DOUBLEMENT ? 0.0015 : 0.00075,
    outputCostPer1K: Date.now() >= GEMINI_FLASH_DOUBLEMENT ? 0.0075 : 0.00375,
    contextWindow: 1000000,
    // Documente par Google. A confirmer par un appel reel.
    maxOutput: 65536,
    capability: 2,
    sortOrder: 2,
    supportsVision: true,
    // Google double son tarif le 1er janvier 2027 (0.75$/3.75$ -> 1.50$/7.50$).
    // Le multiplicateur bascule donc tout seul a cette date : le fixer a 8
    // des maintenant ferait payer le double a nos clients pendant un mois sur
    // un modele qui nous coute encore l'ancien prix, et le laisser a 4 nous
    // ferait vendre a perte des le 1er janvier si personne n'y pense.
    //
    // Evalue au chargement du module. Sur Vercel les lambdas redemarrent en
    // permanence, donc la bascule prend effet dans l'heure ; un processus
    // demarre en decembre et jamais recycle resterait a 4, ce qui est sans
    // consequence a notre echelle.
    creditMultiplier: Date.now() >= GEMINI_FLASH_DOUBLEMENT ? 8 : 4,
  },
  'gemini-pro': {
    id: 'gemini-pro',
    name: 'Gemini 3.1 Pro',
    provider: 'Google',
    // gemini-2.0-pro puis gemini-2.5-pro (fix précédent) n'existent plus -
    // Google renvoie désormais lui-même dans son erreur 404 le nom du
    // modèle de remplacement ("update your code to use
    // models/gemini-3.1-pro-preview"). Les modèles Gemini tournent vite :
    // si ça recasse, vérifier le message d'erreur exact de Google avant de
    // deviner un nom.
    apiIdentifier: 'gemini-3.1-pro-preview',
    apiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-pro-preview:generateContent',
    inputCostPer1K: 0.002,
    outputCostPer1K: 0.012,
    contextWindow: 1000000,
    // Documente par Google. A confirmer par un appel reel.
    maxOutput: 65536,
    capability: 3,
    sortOrder: 3,
    supportsVision: true,
    creditMultiplier: 12,
  },
  'claude-haiku': {
    id: 'claude-haiku',
    name: 'Claude Haiku 5.5',
    provider: 'Anthropic',
    apiIdentifier: 'claude-haiku-5-5',
    apiBaseUrl: 'https://api.anthropic.com/v1/messages',
    inputCostPer1K: 0.0001,
    outputCostPer1K: 0.0005,
    contextWindow: 1000000,
    // Documente par Anthropic. A confirmer par un appel reel.
    maxOutput: 64000,
    capability: 3,
    sortOrder: 4,
    supportsVision: true,
    creditMultiplier: 1,
    // Page des prix d'Anthropic, lue le 31 decembre 2026 : 0,10 $ / 0,50 $
    // jusqu'a 100 000 jetons de demande, 0,50 $ / 2,50 $ au-dela, cache
    // compris. Sans cette ligne, une longue conversation d'agent nous coutait
    // 1,50 $ par million de credits, deux fois et demie le plafond.
    tarifLong: { auDela: 100_000, facteur: 5 },
  },
  'claude-sonnet': {
    id: 'claude-sonnet',
    name: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    apiIdentifier: 'claude-sonnet-5-5',
    apiBaseUrl: 'https://api.anthropic.com/v1/messages',
    inputCostPer1K: 0.002,
    outputCostPer1K: 0.010,
    contextWindow: 1000000,
    // Documente par Anthropic. A confirmer par un appel reel.
    maxOutput: 64000,
    capability: 4,
    sortOrder: 5,
    supportsVision: true,
    creditMultiplier: 11,
  },
  'glm-flash': {
    id: 'glm-flash',
    name: 'GLM 5.3 Flash',
    provider: 'OpenRouter',
    // Servi par OpenRouter, pas en direct : c'est une seule integration pour
    // des centaines de modeles, la ou chaque fournisseur direct en apporte un.
    // Leur point d'entree est compatible OpenAI, donc aucun adaptateur.
    apiIdentifier: 'z-ai/glm-5.3-flash',
    apiBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    // Releve sur le catalogue OpenRouter le 31 decembre 2026 : 0,075 $ et
    // 0,25 $ par million (0,036 $ et 0,081 $ un mois plus tot). Majore ici des
    // 5,5 % qu'OpenRouter preleve a l'achat de credits — une grille qui ignore
    // la commission ferait croire a une marge qu'on n'a pas.
    inputCostPer1K: 0.0000791,
    outputCostPer1K: 0.000264,
    // Un million de jetons de contexte pour un vingtieme du prix de Gemini
    // Flash. C'est la raison d'etre de ce modele dans le catalogue : ni
    // Cursor ni Copilot ne proposent ca.
    contextWindow: 1048000,
    // Releve sur OpenRouter le 6 decembre 2026.
    maxOutput: 943718,
    capability: 2,
    sortOrder: 7,
    supportsVision: false,
    // 0,3 et non 1 : a 50/50 ce modele coute 0,172 $/Mtok, soit 0,572 $/Mcr,
    // sous le plafond de 0,600. A 0,2, apres la hausse de decembre, il en
    // coutait 0,857 : vendu a perte. Le laisser a 1 reviendrait a encaisser
    // trois fois son cout au lieu de rendre l'economie a l'utilisateur.
    creditMultiplier: 0.3,
  },
  /*
   * GLM 5.3 et MiniMax M3.1 Flash : mesures sur le banc de 17 taches le
   * 18 decembre 2026, en appel direct a OpenRouter. GLM 5.3 : 15/17, le plus
   * rapide (9 min pour les 17). MiniMax : 16/17, mais en deux fois plus
   * d'etapes. DeepSeek, la reference : environ 95 %. Ils remplacent Qwen
   * Flash, Qwen Coder et Llama Scout, plus faibles ou mal heberges.
   */
  glm: {
    id: 'glm',
    name: 'GLM 5.3',
    provider: 'OpenRouter',
    apiIdentifier: 'z-ai/glm-5.3',
    apiBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    // Releve sur OpenRouter le 31 decembre 2026 : 0,0774 $ et 1,554 $ par
    // million, majores des 5,5 % de commission a l'achat de credits.
    inputCostPer1K: 0.0000817,
    outputCostPer1K: 0.00164,
    contextWindow: 1048576,
    maxOutput: 943718,
    capability: 3,
    sortOrder: 4,
    supportsVision: false,
    // 1,5 : a 50/50 il coute 0,861 $/Mtok, soit 0,574 $/Mcr, sous le plafond
    // de 0,600. En agent, ou l'entree domine, il revient bien moins cher.
    creditMultiplier: 1.5,
  },
  'minimax-flash': {
    id: 'minimax-flash',
    name: 'MiniMax M3.1 Flash',
    provider: 'OpenRouter',
    apiIdentifier: 'minimax/minimax-m3.1-flash',
    apiBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    // Releve le 18 decembre 2026 : 0,15 $ et 0,60 $ par million, + 5,5 %.
    inputCostPer1K: 0.000158,
    outputCostPer1K: 0.000633,
    contextWindow: 1048576,
    maxOutput: 524288,
    capability: 3,
    sortOrder: 5,
    // Le catalogue OpenRouter le declare : texte, image et video en entree.
    supportsVision: true,
    // 0,7 : a 50/50 il coute 0,396 $/Mtok, soit 0,565 $/Mcr.
    creditMultiplier: 0.7,
  },
  'gpt-oss': {
    id: 'gpt-oss',
    name: 'GPT-OSS 120B',
    provider: 'OpenRouter',
    apiIdentifier: 'openai/gpt-oss-120b',
    apiBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    // Releve le 31 decembre 2026 : 0,09 $ / 0,36 $ le million, + 5,5 %.
    inputCostPer1K: 0.000095,
    outputCostPer1K: 0.00038,
    // Poids ouverts. L'argument n'est pas le prix mais la provenance : un
    // modele OpenAI sans envoyer le code a OpenAI. C'est une reponse a une
    // question que posent les equipes, pas une ligne de catalogue de plus.
    contextWindow: 131000,
    // Releve sur OpenRouter le 6 decembre 2026.
    maxOutput: 117964,
    capability: 3,
    sortOrder: 9,
    supportsVision: false,
    // 0,45 : 0,238 $/Mtok a 50/50 soit 0,528 $/Mcr, sous le plafond — a
    // surveiller si OpenRouter remonte encore ses tarifs.
    creditMultiplier: 0.45,
  },
  'claude-opus': {
    id: 'claude-opus',
    name: 'Claude Opus 5.5',
    provider: 'Anthropic',
    apiIdentifier: 'claude-opus-5-5',
    apiBaseUrl: 'https://api.anthropic.com/v1/messages',
    inputCostPer1K: 0.004,
    outputCostPer1K: 0.020,
    contextWindow: 1000000,
    // Documente par Anthropic. A confirmer par un appel reel.
    maxOutput: 64000,
    capability: 5,
    sortOrder: 6,
    supportsVision: true,
    creditMultiplier: 22,
  },
  codestral: {
    id: 'codestral',
    name: 'Codestral 2508',
    provider: 'OpenRouter',
    apiIdentifier: 'mistralai/codestral-2508',
    apiBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    // 0,300 $ et 0,900 $ par million au 5 decembre 2026, majores de 5,5 %.
    inputCostPer1K: 0.0003165,
    outputCostPer1K: 0.0009495,
    // Modele de code de Mistral. Interet reel au-dela de la technique : un
    // fournisseur europeen, que des acheteurs demandent explicitement.
    contextWindow: 256000,
    // Releve sur OpenRouter le 6 decembre 2026.
    maxOutput: 204800,
    capability: 3,
    sortOrder: 12,
    supportsVision: false,
    // 1,25 : 0,633 $/Mtok a 50/50, soit 0,506 $/Mcr. Le plus cher des trois,
    // et toujours sous le plafond.
    creditMultiplier: 1.25,
  },
  /*
   * Gemini 4 et Claude Fable : prix lus le 31 decembre 2026 sur les pages
   * officielles de Google et d'Anthropic. Argon n'y est pas : Google l'a
   * retire, les nouveaux projets ne peuvent plus l'appeler et il renvoie vers
   * Carbon. Multiplicateurs cales comme les autres, sous 0,600 $/Mcr a 50/50.
   */
  'gemini-hydrogen': {
    id: 'gemini-hydrogen',
    name: 'Gemini Hydrogen',
    provider: 'Google',
    apiIdentifier: 'gemini-4-hydrogen',
    apiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
    // Le prix exact de Gemini 3.8 Flash a partir du 1er janvier 2027.
    inputCostPer1K: 0.0015,
    outputCostPer1K: 0.0075,
    contextWindow: 1048576,
    // 65 536 en appel direct ; au-dela Google exige un appel en arriere-plan.
    maxOutput: 65536,
    capability: 3,
    sortOrder: 13,
    supportsVision: true,
    creditMultiplier: 8,
  },
  'gemini-neon': {
    id: 'gemini-neon',
    name: 'Gemini Neon',
    provider: 'Google',
    apiIdentifier: 'gemini-4-neon',
    apiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent',
    inputCostPer1K: 0.003,
    outputCostPer1K: 0.015,
    contextWindow: 1048576,
    maxOutput: 65536,
    capability: 4,
    sortOrder: 14,
    supportsVision: true,
    creditMultiplier: 16,
  },
  'gemini-carbon': {
    id: 'gemini-carbon',
    name: 'Gemini Carbon',
    provider: 'Google',
    apiIdentifier: 'gemini-4-carbon',
    apiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-carbon:generateContent',
    inputCostPer1K: 0.004,
    outputCostPer1K: 0.02,
    contextWindow: 1048576,
    maxOutput: 65536,
    capability: 5,
    sortOrder: 15,
    supportsVision: true,
    creditMultiplier: 22,
  },
  'claude-fable': {
    id: 'claude-fable',
    name: 'Claude Fable 5.2',
    provider: 'Anthropic',
    // Anthropic exige de garder 30 jours les demandes faites a ce modele : a
    // dire sur la page Confidentialite avant de l'ouvrir aux clients.
    apiIdentifier: 'claude-fable-5-2',
    apiBaseUrl: 'https://api.anthropic.com/v1/messages',
    inputCostPer1K: 0.008,
    outputCostPer1K: 0.04,
    contextWindow: 1000000,
    maxOutput: 64000,
    capability: 5,
    sortOrder: 16,
    supportsVision: true,
    creditMultiplier: 44,
  },
}

/**
 * Modeles A L'ESSAI : branches, mais jamais encore appeles pour de vrai.
 *
 * Ils ne repondent que si on les demande par leur nom, sur un forfait qui les
 * aura. Ils n'apparaissent ni dans l'editeur, ni sur les pages du site, et ni
 * le mode Auto ni le repli ne les choisissent. Apres un essai reussi avec le
 * compte de test, on deplace l'identifiant dans `PLANS[...].models`.
 */
export const EN_ESSAI: Partial<Record<PlanId, readonly ModelId[]>> = {
  starter: ['gemini-hydrogen'],
  pro: ['gemini-hydrogen', 'gemini-neon', 'gemini-carbon'],
  business: ['gemini-hydrogen', 'gemini-neon', 'gemini-carbon', 'claude-fable'],
  enterprise: ['gemini-hydrogen', 'gemini-neon', 'gemini-carbon', 'claude-fable'],
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    nameFr: 'Découverte',
    price: 0,
    priceLabel: '$0',
    // 500k : a 100 000 credits, deux echanges en mode agent suffisaient a
    // tout epuiser — un prospect ne pouvait pas se faire d'avis. A 500k il
    // en a une douzaine, assez pour tester l'agent sur du vrai code.
    // Coute au pire 0.30$ par compte entierement consomme (0.09$ sur Haiku
    // 5.5, le modele par defaut), plafonne par la limite de deux comptes
    // par machine. Ne pas remonter sans refaire le calcul d'exposition :
    // c'est la seule ligne du produit que personne ne paie.
    tokensPerMonth: 500000,
    maxRequestsPerDay: 200,
    webSearchesPerMonth: 30,
    webCrawlsPerMonth: 5,
    maxCollaborators: 1,
    // GLM Flash a 0,2x et GPT-OSS a 0,45x, contre 1x pour Haiku et 1,25x
    // pour DeepSeek. Le routeur prend deja le moins cher qui suffit a la
    // complexite demandee, donc les ajouter baisse le cout d'un utilisateur
    // gratuit sans rien lui retirer : les modeles plus capables restent la
    // quand la question les merite.
    //
    // Ce ne sont PAS des modeles `:free`. Sur 951 points d'acces sans
    // retention chez OpenRouter, deux seulement sont gratuits, et ce sont
    // des modeles de routage Perplexity. Un vrai modele de code gratuit
    // l'est parce que son fournisseur s'entraine sur ce qu'on lui envoie,
    // ce que notre page de confidentialite exclut.
    //
    // L'ORDRE compte : `list-assistants` sert la meme liste a tout le monde
    // et le premier element est le defaut affiche dans l'editeur. DeepSeek
    // reste en tete pour qu'un utilisateur gratuit ne tombe pas par defaut
    // sur un modele de capacite 2. Le choix reel passe par selectBestModel,
    // qui trie par capacite suffisante puis par cout : les modeles bon
    // marche sont donc bien retenus quand la question s'y prete.
    models: ['deepseek-chat', 'glm', 'minimax-flash', 'claude-haiku', 'glm-flash'],
    features: [
      '500K credits/month',
      '200 requests/day',
      'AI chat + basic autocomplete',
      'Basic Agent mode',
    ],
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    nameFr: 'Starter',
    price: 5,
    priceLabel: '$5',
    tokensPerMonth: 4000000,
    maxRequestsPerDay: 500,
    webSearchesPerMonth: 200,
    webCrawlsPerMonth: 25,
    maxCollaborators: 2,
    // Pas de Sonnet (x11) ni de Gemini Pro (x12) ici : a 4M credits, un seul
    // tour d'agent sur ces modeles coute environ 440 000 credits, soit neuf
    // tours pour le mois entier. Promettre un modele que le plafond ne peut
    // pas financer fait fuir le client des le premier jour ; les modeles
    // chers sont la vraie raison de passer a Pro.
    //
    // En revanche les trois derniers sont la, et c'etait une erreur de les
    // reserver a Pro : Qwen Coder (x0,35) et Llama Scout (x0,4) coutent moins
    // cher par jeton produit que Haiku (x1) et DeepSeek (x1,25) que ce plan
    // sert deja, et Codestral au meme x1,25 que DeepSeek sort a 0,00095 $/1k
    // contre 0,0012. Les ajouter ne deplace pas la marge — le cout par credit
    // reste celui calcule dans MODELS — mais donne enfin a Starter une liste
    // differente de Free, qui autrement n'achete que du quota. Deux d'entre
    // eux sont specialises code, et Llama Scout apporte 1,31M de contexte,
    // le seul de cette gamme de prix a tenir un gros depot en une fois.
    models: ['deepseek-chat', 'glm', 'minimax-flash', 'claude-haiku', 'glm-flash', 'gemini-flash', 'gpt-oss', 'codestral'],
    features: [
      '4M credits/month',
      '500 requests/day',
      'Advanced autocomplete',
      'Full Agent mode',
      'Code-specialised models',
      'Long-context model for whole-repository questions',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    nameFr: 'Pro',
    price: 12,
    priceLabel: '$12',
    tokensPerMonth: 15000000,
    maxRequestsPerDay: 2000,
    webSearchesPerMonth: 800,
    webCrawlsPerMonth: 100,
    maxCollaborators: 5,
    models: ['deepseek-chat', 'glm', 'minimax-flash', 'claude-haiku', 'glm-flash', 'gemini-flash', 'gpt-oss', 'codestral', 'gemini-pro', 'claude-sonnet', 'claude-opus'],
    features: [
      'Everything in Starter, plus:',
      '15M credits/month',
      '2,000 requests/day',
      'Full codebase indexing',
      'Priority support',
    ],
    popular: true,
  },
  business: {
    id: 'business',
    name: 'Business',
    nameFr: 'Business',
    price: 30,
    priceLabel: '$30',
    tokensPerMonth: 40000000,
    maxRequestsPerDay: 5000,
    webSearchesPerMonth: 2500,
    webCrawlsPerMonth: 300,
    maxCollaborators: 20,
    models: ['deepseek-chat', 'glm', 'minimax-flash', 'claude-haiku', 'glm-flash', 'gemini-flash', 'gpt-oss', 'codestral', 'gemini-pro', 'claude-sonnet', 'claude-opus'],
    features: [
      'Everything in Pro, plus:',
      '40M credits/month',
      '5,000 requests/day',
      'Team mode + direct API access',
      'Dedicated support',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    nameFr: 'Enterprise',
    // Facture par siege, 10 sieges minimum = 300 $ plancher. `price` reste
    // le plancher par siege pour les calculs de quota existants.
    //
    // 30 $ et non 35 : a 35 $ pour 40 M de credits, le credit revient a
    // 0,875 $ le million contre 0,800 $ pour dix comptes Pro. L'offre
    // d'equipe couterait donc PLUS cher que des comptes individuels, et un
    // acheteur qui fait le calcul ne la signerait jamais. A 30 $ elle passe
    // a 0,750 $, sous Pro et au niveau de Business.
    //
    // Revu le 30 novembre 2026 : rester sous les concurrents est un choix
    // assume, les references du marche tournant autour de 35 a 40 $ le
    // siege. La marge le permet — au pire cas realiste (50 % de sortie sur
    // le modele le plus couteux) elle reste a +4 $ par siege, frais Paddle
    // deduits.
    //
    // Ce commentaire disait que la mutualisation etait « le seul argument a
    // faire valoir ». Ce n'est plus vrai : le journal d'audit inviolable, la
    // politique de modeles, les plafonds par siege, les clefs fournisseur de
    // l'equipe et la verification de domaine distinguent desormais ce plan
    // de Business pour autre chose que le partage d'un pot commun.
    price: 30,
    priceLabel: 'from $30',
    // 40M par siege, mis en commun pour l'equipe. Un siege entierement
    // consomme a 50 % de sortie sur le modele le plus couteux revient a 24 $
    // pour 28 $ encaisses : la marge tient. 100M/siege mettait le plan en
    // perte de 27 $.
    tokensPerMonth: 40000000,
    maxRequestsPerDay: 99999,
    webSearchesPerMonth: 99999,
    webCrawlsPerMonth: 99999,
    maxCollaborators: 99999,
    models: ['deepseek-chat', 'glm', 'minimax-flash', 'claude-haiku', 'glm-flash', 'gemini-flash', 'gpt-oss', 'codestral', 'gemini-pro', 'claude-sonnet', 'claude-opus'],
    features: [
      '40M credits per seat, pooled',
      'Unlimited requests',
      // Les quatre lignes suivantes decrivent ce qui existe reellement
      // depuis le 30 novembre 2026. Avant, ce plan ne se distinguait de
      // Business que par le pot commun — et annoncait un SSO SAML qui
      // n'existait pas.
      'Audit log + per-seat spend limits',
      'Central model policy',
      'Bring your own provider keys',
      '24/7 support + contractual SLA',
      '10 seats minimum',
    ],
  },
}

/** Les modeles reellement proposes par au moins un forfait : ceux qu'on affiche. */
export function modelesServis(): AIModel[] {
  const servis = new Set(Object.values(PLANS).flatMap((p) => p.models))
  return Object.values(MODELS).filter((m) => servis.has(m.id))
}

export function getModelsForPlan(planId: PlanId): ModelId[] {
  return PLANS[planId].models
}

/**
 * Majoration des longues demandes (1 en dehors). `inputTokens` est la taille
 * TOTALE de la demande, cache compris : c'est ainsi que le fournisseur juge.
 */
export function facteurLong(modelId: string, inputTokens: number): number {
  const long = MODELS[modelId as ModelId]?.tarifLong
  return long && inputTokens > long.auDela ? long.facteur : 1
}

/** Multiplicateur de crédit d'un modèle (défaut 1x si inconnu). */
export function getCreditMultiplier(modelId: string): number {
  return MODELS[modelId as ModelId]?.creditMultiplier ?? 1
}

/**
 * Part du prix d'entrée encore facturée quand le fournisseur a servi les
 * jetons depuis son cache, par fournisseur. Ce sont leurs tarifs réels.
 *
 * DeepSeek est à 0,02 et non 0,1. Releve sur leur grille le 28 novembre
 * 2026 : l'entree cache touche coute 0,003 $/M en heures creuses contre
 * 0,15 $/M en cache manque, et 0,006 contre 0,30 en heures pleines — soit
 * 0,02x dans les deux cas. A 0,1 nous decomptions cinq fois trop de credits
 * sur la partie la moins chere de ce que nous payons, et c'est le chemin de
 * l'AUTOCOMPLETION, celui qui renvoie sans cesse le meme debut de fichier
 * et beneficie donc le plus du cache.
 *
 * Ce n'est pas gratuit pour autant : a credits egaux l'utilisateur obtient
 * environ un quart d'autocompletions en plus, donc autant de jetons de
 * SORTIE en plus, eux au plein tarif. Le cout passe d'environ 0,22 a
 * 0,28 $/Mcr sur ce chemin — loin sous le plafond de 0,600.
 *
 * Un fournisseur inconnu reste à 1 : on ne rend jamais une remise qu'on n'a
 * pas obtenue.
 */
const CACHE_READ_DISCOUNT: Record<string, number> = {
  Anthropic: 0.1,
  DeepSeek: 0.02,
  Google: 0.25,
}

/** Facteur applique aux jetons d'entree relus depuis le cache du fournisseur. */
export function cacheReadFactor(modelId: string): number {
  const provider = MODELS[modelId as ModelId]?.provider ?? ''
  return CACHE_READ_DISCOUNT[provider] ?? 1
}

/**
 * Calcule les crédits (= tokens pondérés) consommés par une requête.
 * On pondère les tokens réels par le coût relatif du modèle, de sorte qu'un
 * modèle cher (Opus 5x) consomme bien plus du quota qu'un modèle bon marché (DeepSeek 0.25x).
 *
 * `cachedInputTokens` est la part de `inputTokens` que le fournisseur a
 * relue depuis son cache — donc comprise dans le total, pas en plus. Elle est
 * facturée au tarif du cache, sinon la boucle d'agent fait payer sept fois le
 * même contexte : un testeur a brûlé 72 % du quota gratuit sur UN prompt,
 * dont ~330 000 crédits de contexte identique renvoyé à chaque étape.
 *
 * L'écriture du cache coûte 1,25x chez Anthropic ; on l'absorbe au lieu de la
 * refacturer. Le premier appel d'une conversation ne doit pas devenir plus
 * cher qu'avant pour l'utilisateur, et la marge reste largement gagnante sur
 * l'ensemble de la session.
 */
export function computeCreditsConsumed(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
  cachedInputTokens = 0,
): number {
  // Un decompte absent ou absurde chez le fournisseur ne doit pas donner NaN :
  // l'enregistrement echouait, et la reponse entiere etait offerte.
  const propre = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)
  const entree = propre(inputTokens)
  const cached = Math.min(propre(cachedInputTokens), entree)
  const weighted = entree - cached + cached * cacheReadFactor(modelId) + propre(outputTokens)
  return Math.ceil(weighted * getCreditMultiplier(modelId) * facteurLong(modelId, entree))
}

// Limite mensuelle du plan. `userCreatedAt` n'est plus utilisé pour un bonus
// premier mois (tous les plans ont un montant mensuel fixe désormais), mais
// reste dans la signature pour ne pas casser les appelants existants.
export function getEffectiveTokenLimit(planId: PlanId, userCreatedAt?: string): number {
  // Un identifiant inconnu (offre retiree, faute en base) faisait planter
  // toute la requete de chat : « reading 'tokensPerMonth' » dans Sentry.
  return (PLANS[planId] ?? PLANS.free).tokensPerMonth
}

/**
 * Un message multimodal (image jointe) a un `content` en tableau de parts
 * ({type: "text"|"image_url", ...}), pas une chaîne - .trim() dessus levait
 * une TypeError et faisait planter tout /chat/completions en 500 dès qu'une
 * image était envoyée. On n'en extrait que le texte.
 */
function extractText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .filter((p: any) => p?.type === 'text' && typeof p.text === 'string')
      .map((p: any) => p.text)
      .join(' ')
  }
  return ''
}

/**
 * La DEMANDE en cours : le dernier message de l'utilisateur.
 *
 * On prenait le dernier message non vide, quel qu'il soit. Dans une boucle
 * d'agent, c'est une sortie d'outil — un fichier lu, la sortie d'une
 * commande. La complexite etait donc recalculee a chaque etape sur du
 * contenu de fichier : un mot comme « architecture » dans un commentaire
 * suffisait a passer sur un modele plus cher, et le modele changeait d'une
 * etape a l'autre du meme tour. Chaque changement perd le cache du
 * fournisseur, qui fait payer le contexte deja vu a 2 % de son prix : tout
 * l'historique etait alors refacture plein tarif.
 *
 * Juger sur la demande garde UN modele pour tout le tour. Sans message
 * utilisateur (appel direct a l'API), on retombe sur l'ancien comportement.
 */
/**
 * Messages que l'extension ou la CLI ajoutent d'elles-memes au nom de
 * l'utilisateur : la verification avant de finir, la reprise apres un
 * resume. Ce ne sont pas des demandes. Les juger faisait monter la note en
 * pleine tache — la consigne de verification parle de « performance » — et
 * le serveur changeait de modele au milieu du travail.
 */
const MESSAGE_AUTOMATIQUE =
  /^\s*(\[Automatic check before finishing|Continue the task from where you left off)/

function getLastMessage(messages: ComplexMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role !== 'user') continue
    const content = extractText(messages[i]?.content)
    if (MESSAGE_AUTOMATIQUE.test(content)) continue
    if (content.trim().length > 0) return content
  }
  for (let i = messages.length - 1; i >= 0; i--) {
    const content = extractText(messages[i]?.content)
    if (content.trim().length > 0) return content
  }
  return ''
}

function sansAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function isGreeting(text: string): boolean {
  return GREETING_PATTERNS.test(text.trim())
}

function hasCode(text: string): boolean {
  return CODE_PATTERNS.test(text)
}

function countTechnicalTerms(text: string): number {
  const termes = [
    ...(text.match(TECHNICAL_TERMS) ?? []),
    ...(text.match(COMPLEX_TERMS) ?? []),
  ].map((t) => t.toLowerCase())
  return new Set(termes).size
}

function hasCodeBlocks(text: string): boolean {
  return (text.match(/```/g) || []).length >= 2
}

function estimateOutputLength(messages: ComplexMessage[]): number {
  let totalChars = 0
  for (const msg of messages) {
    totalChars += msg.content?.length || 0
  }
  return totalChars
}

/**
 * Ne garde que l'instruction de l'utilisateur, sans le contexte qu'on y a
 * injecte : blocs de code, contenus de fichiers et citations.
 *
 * C'est la cle du calcul. En mode agent, chaque message embarque des
 * fichiers entiers — mesurer sa longueur brute revient a mesurer la taille
 * du projet, pas la difficulte de la demande.
 */
function instructionOnly(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')        // blocs de code
    .replace(/^\s*>.*$/gm, ' ')              // citations
    .replace(/<[^>]+>[\s\S]*?<\/[^>]+>/g, ' ') // blocs de contexte balises
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Difficulte estimee de la demande, de 1 a 5.
 *
 * L'ancienne version notait surtout le VOLUME : un message de plus de 1000
 * caracteres valait 5 a lui seul. En mode agent ou chaque requete transporte
 * le contenu des fichiers, la note etait donc toujours au maximum, et seul
 * le modele le plus capable du plan etait retenu — a chaque tour, quel que
 * soit le travail demande. Un utilisateur qui demandait « renomme cette
 * variable » payait le prix d'une refonte d'architecture.
 *
 * On juge maintenant l'instruction seule, et surtout ce qu'elle demande.
 */
export function analyzeComplexity(messages: ComplexMessage[]): number {
  const raw = getLastMessage(messages)
  // Les motifs sont ecrits sans accents (« reecri », « securis »). Un
  // utilisateur francais tape « réécris » : sans cette normalisation, la
  // moitie des verbes de conception ne se reconnaissaient jamais.
  const ask = sansAccents(instructionOnly(raw))
  // Les tours de l'UTILISATEUR, pas tous les messages. En mode agent, chaque
  // appel d'outil ajoute deux messages : la note montait au milieu d'une
  // tache et le serveur changeait de modele en plein travail.
  const tours = messages.filter(
    (m) => m?.role === 'user' && extractText(m.content).trim().length > 0,
  ).length

  // Une salutation ou un remerciement n'a pas besoin d'un gros modele,
  // meme en fin de longue conversation.
  if (isGreeting(ask) && ask.length < 80) return 1

  // L'echelle est calee sur les capacites declarees des modeles :
  //   1-3 : retouche, question, tache de codage ordinaire   -> modeles rapides
  //   4   : conception, diagnostic, refonte                 -> Sonnet
  //   5   : conception ample ET specifiee en detail         -> Opus
  let score = 1

  // Axe 1 : nature de la tache. Le signal le plus fiable, et le seul qui
  // justifie a lui seul un modele plus capable.
  const deepWork = DEEP_WORK_PATTERNS.test(ask)
  if (deepWork) score += 3

  // Axe 2 : vocabulaire technique, mais uniquement SUR LE RESTE de la
  // phrase. Sans cette soustraction, « refactor » comptait deux fois — une
  // fois comme tache de conception, une fois comme terme technique — et une
  // simple refonte sautait directement sur le modele le plus cher.
  const reste = ask.replace(DEEP_WORK_PATTERNS, ' ')
  if (countTechnicalTerms(reste) >= 2) score += 1

  // Axe 3 : une instruction longue ET une tache de conception, c'est une
  // specification detaillee. La longueur seule ne prouve rien.
  if (deepWork && ask.length > 600) score += 1

  // Axe 4 : du code ecrit dans l'instruction, hors blocs de contexte.
  if (hasCode(ask) && !hasCodeBlocks(raw)) score += 1

  // Axe 5 : une conversation tres longue a accumule des contraintes a tenir
  // ensemble. Un seul point, au-dela de 10 demandes de l'utilisateur.

  if (tours > 10) score += 1

  // Le palier 5 ouvre le modele le plus cher du plan. On le reserve aux
  // demandes qui sont A LA FOIS une tache de conception et une specification
  // detaillee : sans cette condition, une phrase de huit mots contenant
  // « refactor » suffisait a declencher Opus, a x22.
  const merite5 = deepWork && ask.length > 600
  const plafond = merite5 ? 5 : 4

  return Math.max(1, Math.min(plafond, score))
}

/** Détecte si une liste de messages contient des images (data URL ou image_url) */
/**
 * Une image collee en TEXTE : une vraie image encodee, pas une mention.
 *
 * Le code des utilisateurs contient souvent `data:image/` — une icone SVG en
 * ligne dans un CSS, un exemple dans un test. Le simple `includes` prenait
 * ces fichiers pour des images : DeepSeek etait ecarte (il ne voit pas) et
 * la requete partait sur Llama Scout, qui n'a aucun fournisseur acceptant
 * les outils. L'agent s'arretait sur un 404 des que il lisait un tel fichier.
 *
 * Une vraie image collee est du base64 d'un format matriciel, sur des
 * centaines de caracteres au minimum.
 */
const IMAGE_COLLEE = /data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]{200,}/

export function hasImageContent(messages: any[]): boolean {
  return messages.some((msg) => {
    if (!msg.content) return false
    // Seul l'utilisateur colle des images. Un resultat d'outil (un fichier
    // lu par l'agent) ou une reponse du modele n'en sont jamais.
    const parle = msg.role === undefined || msg.role === 'user'
    if (typeof msg.content === 'string') {
      return parle && IMAGE_COLLEE.test(msg.content)
    }
    if (Array.isArray(msg.content)) {
      return msg.content.some(
        (part: any) =>
          part.type === 'image_url' ||
          part.type === 'image' ||
          (parle && part.type === 'text' && typeof part.text === 'string' && IMAGE_COLLEE.test(part.text))
      )
    }
    return false
  })
}

/**
 * Modèles temporairement coupés côté opérations (ex: panne de facturation
 * chez un fournisseur) - liste d'ids séparés par des virgules dans la var
 * d'env DISABLED_MODELS. Permet de retirer un modèle en panne du routage
 * sans déploiement de code, et de le réactiver dès que le fournisseur va
 * mieux. Lu à chaque appel (pas de cache) pour pouvoir couper/rétablir sans
 * redémarrer.
 */
function getDisabledModels(): Set<string> {
  const raw = process.env.DISABLED_MODELS ?? ''
  return new Set(raw.split(',').map(s => s.trim()).filter(Boolean))
}

export function selectBestModel(
  userPlan: PlanId,
  preferredModel?: ModelId,
  messages: ComplexMessage[] = []
): { model: AIModel; complexity: number; downgraded: boolean } {
  const disabled = getDisabledModels()
  const availableModels = getModelsForPlan(userPlan).filter(id => !disabled.has(id))
  const available = availableModels.map(id => MODELS[id])
  const complexity = analyzeComplexity(messages)
  const needsVision = hasImageContent(messages as any[])

  // Le modèle choisi par l'utilisateur est toujours respecté tant qu'il fait
  // partie de son plan - la "complexité" du message ne doit JAMAIS l'écraser
  // silencieusement (c'était le bug : un message un peu technique suffisait à
  // rebasculer vers un autre modèle sans le dire à l'utilisateur). Seule
  // l'absence de support vision peut forcer un changement, pour éviter
  // d'envoyer une image à un modèle qui ne peut pas la lire.
  const demandable =
    !!preferredModel &&
    (availableModels.includes(preferredModel) ||
      (!disabled.has(preferredModel) && !!EN_ESSAI[userPlan]?.includes(preferredModel)))
  if (preferredModel && demandable) {
    const chosen = MODELS[preferredModel]
    if (!needsVision || chosen.supportsVision) {
      return { model: chosen, complexity, downgraded: false }
    }
  }

  const sorted = [...available].sort((a, b) => {
    // Si images : les modèles sans vision passent en dernier
    if (needsVision) {
      if (a.supportsVision !== b.supportsVision) return a.supportsVision ? -1 : 1
    }
    const aEnough = a.capability >= complexity ? 0 : 1
    const bEnough = b.capability >= complexity ? 0 : 1
    if (aEnough !== bEnough) return aEnough - bEnough
    // A capacite suffisante, le moins cher gagne. Le tri se faisait sur
    // `sortOrder`, qui classe par prestige et non par prix : gemini-pro (x12)
    // passait avant claude-haiku (x1) alors que les deux ont la meme
    // capacite. En mode Auto l'utilisateur demande qu'on choisisse pour lui ;
    // a qualite egale, prendre douze fois plus cher est indefendable.
    if (aEnough === 0) {
      if (a.creditMultiplier !== b.creditMultiplier) {
        return a.creditMultiplier - b.creditMultiplier
      }
      return a.sortOrder - b.sortOrder
    }
    if (a.capability !== b.capability) return b.capability - a.capability
    return a.creditMultiplier - b.creditMultiplier
  })

  return {
    model: sorted[0],
    complexity,
    downgraded: preferredModel ? true : false,
  }
}

/**
 * Modèles à essayer, dans l'ordre, pour une requête donnée.
 *
 * Le premier élément est celui que `selectBestModel` aurait retenu ; les
 * suivants sont les autres modèles du plan, du plus adapté au moins adapté.
 *
 * Pourquoi une liste plutôt qu'un seul modèle : le choix se faisait une fois
 * pour toutes avant l'appel. Si le fournisseur retenu était saturé (429 de
 * Google, d'Anthropic…), l'erreur brute repartait telle quelle vers
 * l'utilisateur — alors que d'autres modèles de son plan, chez d'autres
 * fournisseurs, étaient disponibles. Le repli par plan existait, le repli par
 * panne n'existait pas.
 */
/**
 * Restreint une liste de candidats aux modeles que l'equipe autorise.
 *
 * `allowed` a `null` veut dire « aucune restriction » — et non « rien
 * d'autorise ». La confusion entre les deux couperait l'acces de toutes les
 * equipes qui n'ont jamais touche au reglage, c'est-a-dire presque toutes.
 *
 * Si le filtre ne laisse rien, on rend la liste d'origine plutot qu'une
 * liste vide : une equipe qui a restreint vers des modeles absents de son
 * plan a fait une erreur de configuration, et la bonne reponse est de
 * continuer a servir, pas de bloquer tout le monde jusqu'a ce qu'un
 * administrateur s'en apercoive. Le cas est signale par le booleen rendu.
 */
export function filtrerModelesAutorises(
  candidats: AIModel[],
  allowed: string[] | null | undefined,
): { candidats: AIModel[]; restreint: boolean; configurationVide: boolean } {
  if (!allowed || allowed.length === 0) {
    return { candidats, restreint: false, configurationVide: false }
  }
  const permis = new Set(allowed)
  const retenus = candidats.filter((m) => permis.has(m.id))
  if (retenus.length === 0) {
    return { candidats, restreint: false, configurationVide: true }
  }
  return {
    candidats: retenus,
    restreint: retenus.length !== candidats.length,
    configurationVide: false,
  }
}

/**
 * Modeles dont le travail d'AGENT a ete mesure sur le banc de Nexora
 * (depot Nexora, dossier eval/ : 17 taches avec tests caches).
 *
 *   deepseek-chat : 47/51 (92 %) le 15 dec 2026, puis 94 a 100 % avec la
 *                   verification integree.
 *
 * Pourquoi ca compte : a capacite egale, le tri prenait le moins cher, donc
 * gpt-oss (gratuit) ou qwen-coder (Pro) pour tout le travail d'agent en
 * mode Auto — deux modeles jamais mesures, servis par un seul fournisseur.
 * Un modele mesure passe maintenant devant, a capacite suffisante. Les
 * autres ne sont pas exclus : ils restent dans la liste de repli. Ajouter un
 * modele ici seulement apres un passage complet du banc.
 */
export const AGENT_MESURE: readonly ModelId[] = ['deepseek-chat', 'glm', 'minimax-flash']

/**
 * Remonte en tete les modeles mesures sur le banc, quand leur capacite
 * suffit a la demande. Le reste garde son ordre (tri stable) : si la
 * demande exige plus que ce que les modeles mesures savent faire, le
 * modele plus capable reste premier.
 */
export function prefererAgentsMesures(candidats: AIModel[], complexity: number): AIModel[] {
  // Si aucun candidat n'atteint la note (forfait gratuit et tache de niveau
  // 4), on vise le meilleur niveau disponible : sinon le moins cher des
  // modeles insuffisants passait devant le modele mesure de meme niveau.
  const plafond = Math.max(0, ...candidats.map((m) => m.capability))
  const vise = Math.min(complexity, plafond)
  // Dans l'ordre du banc : DeepSeek, puis GLM 5.3 (rapide), puis MiniMax
  // (excellent mais en deux fois plus d'etapes).
  const rang = (m: AIModel) => {
    const i = AGENT_MESURE.indexOf(m.id)
    return m.capability >= vise && i !== -1 ? i : AGENT_MESURE.length
  }
  return [...candidats].sort((a, b) => rang(a) - rang(b))
}

/**
 * L'ordre des modeles pour un tour d'agent (requete avec outils).
 *
 * En Auto : les modeles mesures d'abord, a capacite suffisante.
 * En choix EXPLICITE : le modele choisi reste en tete, mais s'il tombe, ses
 * remplacants sont les modeles mesures, pas les moins chers. Vu le 18
 * decembre 2026 : Claude Sonnet coupe, GLM Flash (capacite 2) prenait le
 * relais, ecrivait ses actions en texte et echouait sur un gros fichier.
 */
export function ordonnerPourAgent(
  candidats: AIModel[],
  complexity: number,
  choix: 'auto' | 'explicite',
): AIModel[] {
  const parmi = (liste: AIModel[]) => {
    const capables = liste.filter((c) => c.capability >= 3)
    const ordonnes = prefererAgentsMesures(capables.length > 0 ? capables : liste, complexity)
    // Les moins capables restent en dernier recours, jamais retires.
    return [...ordonnes, ...liste.filter((c) => !ordonnes.includes(c))]
  }
  if (choix === 'auto') {
    const capables = candidats.filter((c) => c.capability >= 3)
    return prefererAgentsMesures(capables.length > 0 ? capables : candidats, complexity)
  }
  if (candidats.length === 0) return candidats
  return [candidats[0], ...parmi(candidats.slice(1))]
}

export function getFailoverCandidates(
  userPlan: PlanId,
  preferredModel?: ModelId,
  messages: ComplexMessage[] = []
): { candidates: AIModel[]; complexity: number; downgraded: boolean } {
  const { model: first, complexity, downgraded } = selectBestModel(
    userPlan,
    preferredModel,
    messages
  )

  const disabled = getDisabledModels()
  const needsVision = hasImageContent(messages as any[])

  const rest = getModelsForPlan(userPlan)
    .filter(id => !disabled.has(id) && id !== first.id)
    .map(id => MODELS[id])
    // Une requête avec image ne doit pas retomber sur un modèle aveugle : il
    // répondrait à côté au lieu d'échouer franchement.
    .filter(m => m && (!needsVision || m.supportsVision))
    .sort((a, b) => {
      const aEnough = a.capability >= complexity ? 0 : 1
      const bEnough = b.capability >= complexity ? 0 : 1
      if (aEnough !== bEnough) return aEnough - bEnough
      // Meme regle : un repli ne doit pas couter plus cher que l'original.
      if (aEnough === 0) {
        if (a.creditMultiplier !== b.creditMultiplier) {
          return a.creditMultiplier - b.creditMultiplier
        }
        return a.sortOrder - b.sortOrder
      }
      if (a.capability !== b.capability) return b.capability - a.capability
      return a.creditMultiplier - b.creditMultiplier
    })

  return { candidates: [first, ...rest], complexity, downgraded }
}

/**
 * Cout d'une image en jetons, forfaitaire.
 *
 * C'est l'ordre de grandeur d'un plein cadre chez Anthropic. Mesurer la
 * longueur du base64 n'a aucun sens : les fournisseurs facturent au pave de
 * pixels, pas au caractere, et quatre caracteres par jeton donnerait des
 * centaines de milliers de jetons pour une seule capture d'ecran.
 */
const IMAGE_TOKENS = 1600

/**
 * Estimation a quatre caracteres par jeton. Grossiere mais suffisante : elle
 * ne sert qu'au controle de solde fait avant l'appel et a la garde de taille
 * de contexte. Le decompte reel vient du fournisseur.
 *
 * Un message multimodal a un `content` en tableau de parts. `content.length`
 * y vaut le NOMBRE de parts : une capture d'ecran etait donc estimee a un
 * jeton, et une conversation pleine d'images passait le controle de solde
 * comme si elle etait vide.
 */
export function estimateTokens(messages: { content?: unknown }[]): number {
  let total = 0
  for (const msg of messages) {
    const content = msg?.content
    if (typeof content === 'string') {
      total += Math.ceil(content.length / 4)
      continue
    }
    if (!Array.isArray(content)) continue
    for (const part of content) {
      if (typeof part === 'string') {
        total += Math.ceil(part.length / 4)
      } else if (part?.type === 'text' && typeof part.text === 'string') {
        total += Math.ceil(part.text.length / 4)
      } else if (part?.type === 'image' || part?.type === 'image_url') {
        total += IMAGE_TOKENS
      } else if (part && typeof part === 'object') {
        // Resultat d'outil ou bloc inconnu : on mesure sa forme serialisee.
        total += Math.ceil(JSON.stringify(part).length / 4)
      }
    }
  }
  return total
}

export function calculateCost(model: AIModel, inputTokens: number, outputTokens: number): number {
  const inputCost = (inputTokens / 1000) * model.inputCostPer1K
  const outputCost = (outputTokens / 1000) * model.outputCostPer1K
  return inputCost + outputCost
}

/**
 * Ce qu'on annonce a quelqu'un qui vient de souscrire : son volume mensuel et
 * les modeles qu'il a desormais.
 *
 * Derive du catalogue plutot que recopie dans les e-mails : les paliers
 * changent, et un message qui promet des modeles retires est pire que pas de
 * message.
 */
export function planHighlights(planId: string): { credits: string; models: string } {
  const plan = PLANS[planId as PlanId]
  if (!plan) return { credits: '', models: '' }

  const noms = plan.models
    .map((m) => MODELS[m as ModelId]?.name)
    .filter((n): n is string => !!n)

  // « A, B, C and D » plutot que « A, B, C, D » : c'est une phrase, pas une
  // liste a puces.
  const models =
    noms.length > 1
      ? `${noms.slice(0, -1).join(', ')} and ${noms[noms.length - 1]}`
      : (noms[0] ?? '')

  return { credits: plan.tokensPerMonth.toLocaleString('en-US'), models }
}
