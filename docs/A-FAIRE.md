# À faire

Tenue au 1er décembre 2026, au soir. Ce qui est fait n'y figure pas : le dépôt en porte
la trace.

**Principe retenu par Bryan** : on construit une fonctionnalité intéressante
_avant_ qu'un client la demande. L'utilisateur doit arriver et la trouver, pas
l'attendre.

---

## 1. Bloquant — publication VS Code

Le jeton Azure est mort le 1er décembre 2026 : Microsoft a retiré les jetons
globaux, et sa procédure officielle n'en documente aucun autre type qui
fonctionne avec `vsce`. **Il n'y a plus de jeton à créer.**

| Voie                                | État                            | Coût                                                      |
| ----------------------------------- | ------------------------------- | --------------------------------------------------------- |
| GitHub Actions + Trusted Publishing | workflow prêt, politique créée   | gratuit — **bloqué par la facturation Actions**            |
| Azure Pipelines + Entra ID          | à configurer                    | gratuit : 1 800 min/mois, une publication en consomme ~30  |
| Téléversement manuel                | disponible tout de suite        | gratuit, cinq fichiers à déposer par version               |

La politique Trusted Publishing se recrée en deux minutes si elle a expiré :
`kemzang-Bryan` / `Nexora` / `nexora-release.yml`, Environment vide.

---

## 2. Plusieurs clefs pour un même fournisseur

**Ce qui marche déjà** : une équipe configure une clef par fournisseur —
Anthropic, Google, DeepSeek, OpenRouter. Si l'une est épuisée, le repli
bascule vers un autre modèle, donc souvent un autre fournisseur, donc une
autre clef. Les motifs « crédit épuisé » sont déjà reconnus.

**Ce qui manque** : deux clefs pour le _même_ fournisseur, avec bascule quand
la première est épuisée. Un index unique partiel impose aujourd'hui une seule
clef active par fournisseur — choix volontaire, « laquelle a servi ? » est la
question qu'on ne veut pas se poser après un incident.

Pour le lever, il faudra un ordre de priorité explicite plutôt que plusieurs
clefs actives sans règle, et consigner dans l'audit laquelle a répondu.

---

## 3. SAML / SSO réel

Dépend de **Supabase Pro** (25 $/mois) : le SAML 2.0 pour les projets y est
inclus, plus 0,015 $ par utilisateur SSO actif.

Les prérequis sont faits : vérification DNS des domaines, blocage des domaines
publics, rattachement qui exige la preuve.

Attention à leur vocabulaire : « SSO for Supabase Dashboard » (plan Team)
concerne _notre_ connexion à Supabase. Ce qu'il nous faut est « SAML 2.0 for
Projects », sur le plan Pro.

---

## 4. Provisioning SCIM

Après le SAML. Crée et révoque les comptes depuis l'annuaire du client. C'est
la question qui suit immédiatement le SSO chez un acheteur entreprise.

---

## 5. Deux défauts vus dans Sentry — corrigés le 15 décembre 2026

À vérifier dans Sentry une fois la prochaine version IntelliJ (2.1.8) publiée :
les deux doivent cesser d'apparaître.

**`SideEffectGuard$SideEffectNotAllowedException: INVOKE_LATER`** — nos
écouteurs réagissaient à la copie invisible qu'IntelliJ modifie pour l'aperçu
d'Alt+Entrée, où tout effet de bord est interdit. Ils l'ignorent désormais
(`listeners/VraiFichier.kt`). Cause déduite du code, faute de trace complète :
si l'erreur revient, la trace dira où.

**`NoSuchFileException` sur `.../codeium/...`** — le SDK Sentry installait un
capteur d'exceptions global à la JVM, donc recevait les plantages de tous les
plugins. Désactivé : seules partent les erreurs que notre code signale.

---

## 6. Autres modèles OpenRouter

Trois en place — GLM 5.3 Flash, Qwen 3.7 Flash, GPT-OSS 120B — sur Pro,
Business et Enterprise. Le catalogue en compte 476 ; chaque ajout tient en
trois lignes dans `MODELS`.

**Piège vérifié** : certaines entrées portent un prix sentinelle de
`-1000000` (vu sur `nvidia/switchyard`). Un tri naïf sur « le moins cher » les
choisirait.

---

## 7. Mesurer avant de promettre

Trois choses qu'on a construites ou envisagées sans les éprouver. Tant
qu'elles ne sont pas mesurées, on ne les vend pas.

**Les skills sur les modèles bon marché.** Une skill n'est chargée que si le
modèle décide d'appeler `read_skill`. GLM et Qwen sont en capacité 2 et
appellent les outils moins fidèlement que Sonnet. Une skill jamais chargée
est pire qu'une règle toujours présente : elle donne l'illusion d'une
consigne appliquée. À mesurer avant d'en faire un argument Pro.

**Les skills venues de GitHub, avec leurs fichiers annexes.** `read_skill`
rend le corps du `SKILL.md` puis la LISTE des chemins voisins, à charge pour
le modèle de les ouvrir. Pour une skill dans le dépôt, ça marche. Pour une
skill dans `~/.nexora/skills`, les fichiers sont hors de l'espace de travail
et l'outil de lecture risque de refuser. Jamais testé — c'est une lecture du
code, pas une mesure.

**L'épinglage du collage.** La fonction est testée sur un vrai document
ProseMirror, mais le serveur de développement du GUI ne démarre pas en
autonome (`require is not defined`, défaut de bundling antérieur). La preuve
finale sera au premier collage après installation de la 2.1.4.

---

### Routage Auto : n'utiliser que des modèles mesurés (16 décembre 2026)

En mode Auto, le travail d'agent va d'abord vers un modèle **mesuré sur le banc** (`AGENT_MESURE` dans `lib/models.ts`, aujourd'hui DeepSeek seul). Avant, il partait vers gpt-oss (gratuit) ou qwen-coder (Pro), jamais mesurés et servis par OpenRouter seul. Ces modèles restent dans la liste de repli.

**À faire quand le crédit OpenRouter sera rechargé :** un passage du banc sur gpt-oss et qwen-coder (quelques centimes chacun). S'ils réussissent aussi bien que DeepSeek, ajoute-les à `AGENT_MESURE` : ils sont moins chers.

## 8. Répartition de charge préventive

Ce qui existe est RÉACTIF : on essaie, on attend l'échec, on passe au
suivant — avec depuis le 1er décembre un disjoncteur qui écarte 60 secondes
un fournisseur ayant échoué trois fois.

Ce qui manque est PRÉVENTIF : répartir avant la saturation. Impossible
aujourd'hui, parce qu'on ne mesure ni la latence par fournisseur ni le
nombre de requêtes en vol. Sans ces mesures, « répartir » revient à tirer au
sort. L'ordre est donc : instrumenter d'abord, router ensuite.

---

## 9. Ce qu'Anthropic a et que nous n'avons pas

Relevé sur `claude.com/pricing` le 1er décembre 2026. À prendre par ordre de
valeur pour un acheteur, pas dans l'ordre de la liste.

- **Déploiement de skills à l'échelle de l'organisation.** Chez eux c'est au
  niveau Team, pas Enterprise. C'est le manque le plus net : notre mécanique
  de skills est locale, rien ne permet à une entreprise de les pousser à tous
  ses postes.
- **Instructions d'organisation** — un prompt système maison imposé à tous.
- **API de conformité** : accès programmatique aux journaux, pour alimenter
  le SIEM du client. C'est ce qui fait passer un journal d'audit du statut
  d'affichage à celui d'outil.
- **Rôles fins** (qui peut utiliser quel produit, quel connecteur, quel
  budget) — nous n'avons que propriétaire / admin / membre.
- **SCIM**, déjà au point 4.
- Hors de portée tant qu'aucun client ne le demande : clés de chiffrement
  gérées par le client, inférence localisée, HIPAA, contrôle d'accès réseau.

Ce que nous avons DÉJÀ et qu'ils réservent à Enterprise, à 30 $ contre
20 $ + usage chez eux : journal d'audit, plafonds par siège, liste blanche
d'IP, vérification de domaine, politique centrale de modèles.

---

## 10. Paliers à 100 et 200 $ — quand, et avec quoi

**Quand.** Cursor vend Super à 100 $ et Ultra à 200 $. On ajoute quand le
signal sera là : un utilisateur Pro qui atteint son plafond plusieurs mois
de suite. La limite journalière et le suivi d'usage permettent de le voir
venir — donc on attend la donnée, on ne devine pas.

**Avec quoi.** Chez Anthropic, le siège à 100 $ n'achète AUCUNE
fonctionnalité de plus —
seulement cinq fois plus d'usage. La gouvernance se joue à la frontière
Team/Enterprise. Copier leur grille n'aurait donc aucun sens : à ce prix, ce
qui se vend est du volume plus UNE chose qu'on ne trouve pas ailleurs.

**Le rapport d'économie.** Nous routons vers le modèle le moins cher qui
suffit — personne d'autre ne le fait, donc personne ne peut le mesurer. Un
relevé mensuel « vos 40 M de crédits auraient coûté X sur Claude seul, ils
vous ont coûté Y » transforme le routage en argument chiffré et vérifiable.
C'est la meilleure des trois, et elle découle de ce qui est déjà construit.

**BYOK à prix fixe.** « Apportez vos clés, payez l'outil et la gouvernance,
zéro marge sur les jetons. » Le chiffrement et le stockage des clefs
existent déjà. Anthropic ne peut structurellement pas répondre à ça.

**Budgets par projet.** Les plafonds par siège existent ; par dépôt, non.
« L'équipe mobile a 5 M, le monorepo 20 M » est la question que pose un
directeur technique, et personne ne la traite.

---

## 11. Dettes connues, petites

- **Features de plan dupliquées.** Réglé : `lib/offres-coherentes.test.ts`
  compare les faits (crédits, requêtes par jour, sièges) dans les quatre
  langues depuis le 5 décembre.
- **`user_subscriptions.tokens_remaining`** est écrite à chaque paiement et
  **lue nulle part**. Colonne morte. À supprimer, ou à utiliser.
- **Images collées** : elles s'insèrent au curseur, alors que le texte collé
  est désormais épinglé en tête. Incohérent.
- **Icônes fusée** sur `/about` et le bas de `/pricing` : décoratives, pas
  des logos. À trancher.
- **Tests morts.** Réglé le 15 décembre : la suite Jest de `core` (56
  fichiers `*.test.ts`) ne tournait plus du tout — `sqlite3` cassé par la
  construction des paquets, lanceur `cross-env` non exécutable. Elle passe :
  835 tests. Si `npm test` répond « cross-env: Permission denied » après une
  réinstallation : `chmod +x core/node_modules/cross-env/src/bin/cross-env.js`.

---

## À vérifier, hors dépôt

- **Région du cache Upstash.** Les fonctions tournent à Francfort pour être
  près de Supabase (`eu-central-1`). Si Upstash est ailleurs, il ajoute un
  aller-retour lointain sur le même chemin.
- **Multiplicateur Gemini Flash.** Il bascule seul de ×4 à ×8 le
  1er janvier 2027, prix et multiplicateur ensemble. Vérifier début janvier
  que la bascule a bien eu lieu.
- **Vercel Pro.** Hobby plafonne les fonctions à 300 s, donc `maxDuration = 300`
  passe : ce n'était pas le motif. Le vrai est que Hobby interdit l'usage
  commercial.
- **Sauvegardes Supabase.** Aucune sur le plan gratuit. À prendre avant de
  prospecter, pas après : le risque croît avec le nombre de clients.
- **Crédit chez les fournisseurs : la panne du 15 décembre 2026.** Ce jour-là,
  vers 13 h 30, trois fournisseurs sur quatre refusaient nos appels en même
  temps : Anthropic (crédit prépayé épuisé), OpenRouter (crédit presque à
  zéro) et Google (clé sur l'offre gratuite, 20 requêtes par jour pour Gemini
  Flash). Seul DeepSeek répondait, et le serveur ne l'essayait jamais : les
  utilisateurs recevaient « tous les modèles sont occupés ». Corrigé côté code
  le même jour (`lib/repli.ts`, règle 3 : un refus de compte ne consomme plus
  de tentative). Mais le code ne remplace pas le crédit :
  - **Anthropic** : activer la recharge automatique et une alerte de solde
    (console.anthropic.com → Plans & Billing) ;
  - **OpenRouter** : même chose (openrouter.ai/settings/credits). 10 $
    couvrent une cinquantaine d'utilisateurs gratuits allant au bout de
    leurs 500 000 crédits (0,155 $ l'un sur GLM Flash) ;
  - **Google** : la clé doit être sur un projet avec facturation, sinon
    Gemini reste plafonné à 20 requêtes par jour pour tous les clients ;
  - **pour le voir venir** : `vercel logs --environment production --level
    error --since 1h`, chercher « credit balance » et « free_tier ».
- **Le `TypeError` sur `tokensPerMonth` s'est-il arrêté ?** Dernière
  occurrence vue à ~12 h 15 le 1er décembre, correctif déployé à ~11 h 40.
  Cohérent, mais non prouvé : Sentry arrondit. Rouvrir Issues et regarder la
  date de *Last Seen*. S'il continue après le 1er décembre, la collision de
  clefs de cache n'était pas la seule cause.
- **Quota Sentry.** 5 000 événements par mois ; au-delà ils sont JETÉS. Le
  `git` absent en produisait 312 par jour à lui seul. Après le filtre et le
  correctif, la pente doit s'aplatir — à regarder sous trois jours.

---

## Publications

État au 14 décembre 2026 :

- **Open VSX** — 2.1.7, cinq plateformes.
- **npm `@nexoracoding/cli`** — 2.1.7.
- **JetBrains** — 2.1.7, les deux archives (262 et 253).
- **VS Code Marketplace** — 2.1.7, cinq plateformes.

Migrations : **029 appliquée** le 1er décembre 2026.

---

## Décisions déjà prises, pour mémoire

- **Cloudflare Workers AI : abandonné.** OpenRouter le domine sur le même
  besoin — coût d'intégration identique, 476 modèles contre 9, et son
  catalogue contient déjà les modèles ouverts.
- **Programme start-up : fermé.** Au pire cas, Pro remisé perdait de l'argent
  dans les deux modes de taxe.
- **`win32-arm64` : abandonné.** Ce n'est pas du 32 bits mais Windows sur
  processeur ARM. Marché petit, et bloqué faute de binaire sqlite3 pour cette
  cible — `scripts/package-all.js` le dit en commentaire. On reste à cinq
  cibles.
- **Modèles OpenRouter `:free` : impasse.** Sur 951 points d'accès sans
  rétention, DEUX sont gratuits, et ce sont des modèles de routage
  Perplexity. Un modèle de code gratuit l'est parce que son fournisseur
  s'entraîne dessus, et l'opt-out d'OpenRouter fonctionne par EXCLUSION : il
  retire ces fournisseurs du routage au lieu de rendre les données privées.
  On a mis à la place des modèles payants très bon marché sur le plan
  gratuit — GLM ×0,2 et GPT-OSS ×0,45.
- **Prix Enterprise : 30 $ et non 35.** À 35 $ pour 40 M de crédits, le crédit
  reviendrait à 0,875 $ le million contre 0,800 $ pour dix comptes Pro :
  l'offre d'équipe coûterait plus cher que des comptes individuels. Rester
  sous les références du marché est assumé.
