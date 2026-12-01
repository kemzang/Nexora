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

## 5. Deux défauts vus dans Sentry, pas urgents

Relevés le 1er décembre 2026 en lisant la liste des incidents. Faibles
volumes, donc pas prioritaires — mais ils ne doivent pas se perdre dans une
conversation.

**`SideEffectGuard$SideEffectNotAllowedException: INVOKE_LATER`** — 6
événements, greffon JetBrains. On appelle `invokeLater` dans un contexte où
la plateforme IntelliJ l'interdit. C'est un vrai défaut de notre code, pas
du bruit : la pile pointe `com.intellij.model.SideEffectGuard` dans
`checkSideEffectAllowed`. À chercher du côté des écritures de document
déclenchées pendant une lecture.

**`NoSuchFileException` sur un chemin `.../codeium/...`** — 1 événement.
Ce n'est pas notre fichier : on remonte l'erreur d'un **autre** greffon.
Deux explications possibles, et il faut trancher avant de toucher quoi que
ce soit : ou notre gestionnaire d'erreurs est trop large et avale ce qui ne
le regarde pas, ou Android Studio nous transmet les exceptions de tous les
greffons. Le second cas ne se corrige pas chez nous, mais il fausse nos
statistiques — et pollue un quota Sentry déjà étroit.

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
- **Vercel Pro.** Hobby plafonne les fonctions à 300 s, donc `maxDuration = 300`
  passe : ce n'était pas le motif. Le vrai est que Hobby interdit l'usage
  commercial.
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

Et la **2.1.4** reste à construire. Elle porte tout ce qui a été corrigé le
1er décembre : confidentialité, réponses tronquées, affichage agent compact,
modèle choisi respecté, erreurs discrètes, collage épinglé, skills
utilisables, textes repassés en anglais, et le `git` absent qui ne plante
plus.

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
- **Prix Enterprise : 30 $ et non 35.** À 35 $ pour 40 M de crédits, le crédit
  reviendrait à 0,875 $ le million contre 0,800 $ pour dix comptes Pro :
  l'offre d'équipe coûterait plus cher que des comptes individuels. Rester
  sous les références du marché est assumé.
