# À faire

Tenue au 30 novembre 2026. Ce qui est fait n'y figure pas : le dépôt en porte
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

## 5. Sélecteur d'équipe sur les autres écrans

Un compte peut appartenir à plusieurs équipes, et la clef API désigne celle à
facturer. Mais le sélecteur n'existe que dans la section Équipe : les écrans
Facturation et Usage montrent encore l'équipe par défaut, c'est-à-dire la plus
ancienne.

---

## 6. Paliers à 100 et 200 $

Cursor vend Super à 100 $ et Ultra à 200 $. À ajouter quand le signal sera là :
un utilisateur Pro qui atteint son plafond plusieurs mois de suite. La limite
journalière et le suivi d'usage permettent de le voir venir.

---

## 7. Autres modèles OpenRouter

Trois en place — GLM 5.3 Flash, Qwen 3.7 Flash, GPT-OSS 120B — sur Pro,
Business et Enterprise. Le catalogue en compte 476 ; chaque ajout tient en
trois lignes dans `MODELS`.

**Piège vérifié** : certaines entrées portent un prix sentinelle de
`-1000000` (vu sur `nvidia/switchyard`). Un tri naïf sur « le moins cher » les
choisirait.

---

## À vérifier, hors dépôt

- **Région du cache Upstash.** Les fonctions tournent à Francfort pour être
  près de Supabase (`eu-central-1`). Si Upstash est ailleurs, il ajoute un
  aller-retour lointain sur le même chemin.
- **Multiplicateur Gemini Flash.** Il bascule seul de ×4 à ×8 le
  1er janvier 2027, prix et multiplicateur ensemble. Vérifier début janvier
  que la bascule a bien eu lieu.
- **Vercel Pro.** Hobby interdit l'usage commercial et plafonne les fonctions
  à 60 s, alors que la route de chat déclare `maxDuration = 300`.
- **Sauvegardes Supabase.** Aucune sur le plan gratuit. À prendre avant de
  prospecter, pas après : le risque croît avec le nombre de clients.
- **Solde OpenRouter.** Sans crédits, les trois modèles ne répondent pas — le
  routeur les saute, sans casse.

---

## Publications en retard

VS Code est à jour en 2.1.3. Les autres ne le sont pas :

- **Open VSX** — 2.1.2. Le jeton n'expire pas, c'est sans urgence.
- **npm `@nexoracoding/cli`** — 2.1.2. Demande un jeton Automation.
- **JetBrains** — 2.1.2. Demande la signature, dont le mot de passe n'existe
  que dans la tête de Bryan.

Et la **2.1.4** reste à construire : elle porte le correctif de
confidentialité — l'extension n'envoie plus le contenu des conversations.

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
- **Prix Enterprise : 30 $ et non 35.** À 35 $ pour 40 M de crédits, le crédit
  reviendrait à 0,875 $ le million contre 0,800 $ pour dix comptes Pro :
  l'offre d'équipe coûterait plus cher que des comptes individuels. Rester
  sous les références du marché est assumé.
