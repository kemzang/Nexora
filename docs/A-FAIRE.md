# À faire

Liste tenue au 30 novembre 2026. Ce qui est fait n'y figure pas : le dépôt et
`docs/PUBLICATION.md` en portent déjà la trace.

**Principe retenu par Bryan** : on construit une fonctionnalité intéressante
*avant* qu'un client la demande. L'utilisateur doit arriver et la trouver, pas
l'attendre. Les estimations ci-dessous servent à ordonner, pas à filtrer.

---

## 1. Bloquant — publication VS Code

Le jeton Azure est mort le 1er décembre 2026 : Microsoft a retiré les jetons
globaux, et leur procédure officielle n'en documente aucun autre type qui
fonctionne avec `vsce`. **Il n'y a donc plus de jeton à créer.**

Trois voies, par ordre de préférence :

| Voie | État | Coût |
|---|---|---|
| GitHub Actions + Trusted Publishing | workflow prêt, politique créée | gratuit — **bloqué par la facturation Actions** |
| Azure Pipelines + Entra ID | à configurer | gratuit : 1 800 min/mois, une publication en consomme ~30 |
| Téléversement manuel | disponible tout de suite | gratuit, mais cinq fichiers à déposer par version |

La politique Trusted Publishing expire si elle n'est pas activée, mais elle se
recrée en deux minutes. Valeurs exactes à ressaisir :
`kemzang-Bryan` / `Nexora` / `nexora-release.yml`, Environment vide.

---

## 2. Équipes multiples pour un même compte

**Aujourd'hui impossible**, et verrouillé en base :

```sql
create unique index organization_members_user_unique on organization_members(user_id);
```

Un patron avec deux équipes doit créer deux comptes Nexora, deux adresses.

**Solution retenue : rattacher l'équipe à la clef API, pas au compte.**
L'utilisateur crée une clef « équipe A » et une clef « équipe B », en configure
une par projet. La clef accompagne déjà chaque requête et porte déjà des
réglages — liste d'IP, échéance. Le proxy résoudrait l'organisation depuis la
clef au lieu du compte.

L'alternative — une « organisation active » choisie dans le tableau de bord —
ne marche pas : elle est globale, donc inutilisable avec deux projets ouverts
en même temps.

*Travail : une colonne sur `api_keys`, un changement dans `resolveOrg`, un
sélecteur à la création d'une clef. L'extension n'a rien à changer.*

---

## 3. Plusieurs clefs pour un même fournisseur

**Ce qui marche déjà** : une équipe configure une clef par fournisseur —
Anthropic, Google, DeepSeek, OpenRouter. Si l'une est épuisée, le repli
existant bascule vers un autre modèle, donc souvent un autre fournisseur,
donc une autre clef. Les motifs « crédit épuisé » sont déjà reconnus comme
dignes d'une nouvelle tentative (`OUT_OF_CREDIT` dans la route de chat).

**Ce qui manque** : deux clefs pour le *même* fournisseur, avec bascule quand
la première est épuisée. Un index unique partiel impose aujourd'hui une seule
clef active par fournisseur, choix volontaire — « laquelle a servi ? » est la
question qu'on ne veut pas se poser après un incident.

Pour l'ajouter proprement il faudra un ordre explicite (priorité 1, 2, 3)
plutôt que plusieurs clefs actives sans règle, et consigner dans l'audit
laquelle a répondu.

---

## 4. SAML / SSO réel

Dépend de **Supabase Pro** (25 $/mois) : le SAML 2.0 pour les projets y est
inclus, plus 0,015 $ par utilisateur SSO actif.

Les prérequis sont déjà faits : vérification DNS des domaines, blocage des
domaines publics, rattachement qui exige la preuve.

Attention au vocabulaire de leur page tarifs : « SSO for Supabase Dashboard »
(plan Team) concerne *notre* connexion à Supabase. Ce qu'il nous faut est
« SAML 2.0 for Projects », sur le plan Pro.

---

## 5. Provisioning SCIM

Après le SAML. Crée et révoque les comptes depuis l'annuaire du client, sans
intervention. C'est la question qui suit immédiatement le SSO chez un acheteur
entreprise.

---

## 6. Cible `win32-arm64`

Jamais publiée. Les portables Windows ARM ne peuvent pas installer Nexora.

Bloquée pour une raison précise, écrite dans `scripts/package-all.js` :
« can't be built due to no sqlite3 binaries ». À reprendre si une source de
binaire apparaît, ou en compilant sqlite3 pour cette cible.

---

## 7. Paliers à 100 et 200 $

Cursor vend Super à 100 $ et Ultra à 200 $. À ajouter quand le signal sera là :
un utilisateur Pro qui atteint son plafond plusieurs mois de suite. La limite
journalière et le suivi d'usage permettent maintenant de le voir venir.

---

## 8. Autres modèles OpenRouter

Trois sont en place — GLM 5.3 Flash, Qwen 3.7 Flash, GPT-OSS 120B — sur les
plans Pro, Business et Enterprise. Le catalogue en compte 476 ; chaque ajout
tient en trois lignes dans `MODELS`.

**Piège vérifié** : certaines entrées portent un prix sentinelle de
`-1000000` (vu sur `nvidia/switchyard`). Un tri naïf sur « le moins cher »
les choisirait.

---

## À vérifier, hors dépôt

- **Région du cache Upstash.** Les fonctions tournent à Francfort pour être
  près de Supabase (`eu-central-1`). Si Upstash est ailleurs, il ajoute un
  aller-retour lointain sur le même chemin.
- **Multiplicateur Gemini Flash.** Il bascule seul de ×4 à ×8 le
  1er janvier 2027, prix et multiplicateur ensemble. Rien à faire, mais
  vérifier que la bascule a bien eu lieu début janvier.
- **Vercel Pro.** Le plan Hobby interdit l'usage commercial et plafonne les
  fonctions à 60 s, alors que la route de chat déclare `maxDuration = 300`.
- **Sauvegardes Supabase.** Aucune sur le plan gratuit. À prendre avant de
  prospecter, pas après : le risque croît avec le nombre de clients.

---

## Décisions déjà prises, pour mémoire

- **Cloudflare Workers AI : abandonné.** OpenRouter le domine sur le même
  besoin — coût d'intégration identique, 476 modèles contre 9, et son
  catalogue contient déjà les modèles ouverts.
- **Programme start-up : fermé.** Au pire cas, Pro remisé perdait de l'argent
  dans les deux modes de taxe.
