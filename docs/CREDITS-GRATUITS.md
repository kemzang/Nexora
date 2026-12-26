# Crédits gratuits : qui y a droit, et comment le régler

Le plan gratuit offre des crédits chaque mois. Chaque crédit consommé est un
appel d'IA que Nexora paie. Ces règles évitent qu'une même personne multiplie
les comptes. Les plans payants ne sont jamais concernés.

Le code est dans [`lib/machineAccounts.ts`](../lib/machineAccounts.ts), les
tests dans [`lib/credits-gratuits.test.ts`](../lib/credits-gratuits.test.ts).

## Les trois règles

| Règle | Comptes concernés | Réglage |
|---|---|---|
| Pas de crédits avec une adresse e-mail jetable | Tous | Aucun, toujours active |
| Nombre limité de comptes gratuits par ordinateur | Tous | `MAX_FREE_ACCOUNTS_PER_MACHINE`, dans le code |
| Une première connexion depuis un éditeur ou la CLI est exigée | Ceux créés à partir d'une date | `FREE_CREDITS_REQUIRE_EDITOR_SINCE`, sur Vercel |

En cas de panne de lecture (base, DNS), le compte garde ses crédits : mieux
vaut laisser passer un abus que bloquer un vrai client.

## `FREE_CREDITS_REQUIRE_EDITOR_SINCE`

**Valeur en production : `2026-12-16`**, mise en place le 14 décembre 2026
(Vercel, projet `nexora`, environnement Production).

**Pourquoi elle existe.** La limite par ordinateur ne fonctionne que si l'on
connaît l'ordinateur, et seuls VS Code, IntelliJ et la CLI nous le transmettent.
Un compte créé sur le site, avec une clé utilisée directement, échappait donc à
la limite.

**Ce qu'elle fait.** Un compte gratuit créé à partir de cette date n'a ses
crédits qu'après s'être connecté une fois depuis VS Code, IntelliJ ou la CLI.
D'ici là, il reçoit ce message :

> To activate your free credits, sign in once from the Nexora extension or the
> CLI (latest version).

Les comptes créés avant la date ne changent pas.

**Pourquoi cette date.** Le plugin IntelliJ ne transmet l'identifiant de
l'ordinateur que depuis la 2.1.7. L'activer plus tôt aurait privé de crédits de
vrais utilisateurs d'IntelliJ. La 2.1.7 est en ligne sur JetBrains depuis le
14 décembre 2026.

**La modifier ou la désactiver.** La date est au format `AAAA-MM-JJ` et commence
à minuit UTC. Variable vide, absente ou date illisible : la règle est inactive,
sans message d'erreur. Après tout changement, **redéployer le site**, sinon
l'ancienne valeur reste en service.

Ne pas reculer la date sans raison : les comptes créés entre-temps et jamais
connectés depuis un éditeur perdraient leurs crédits.

## Avant même les crédits : ce qui filtre l'inscription

Mis en place le 24 décembre 2026, après un compte en `@echoplanck.com`
(adresse jetable, 197 000 crédits consommés en deux heures) passé à travers.

| Barrière | Où elle se règle | Ce qu'elle arrête |
|---|---|---|
| Liste des domaines jetables | `lib/domaines-jetables.json` (liste publique, `npm run maj:jetables`) et `VUS_CHEZ_NOUS` dans `lib/emails-jetables.ts` (nos ajouts, que la mise à jour n'efface pas) | Les services jetables connus, par le domaine ou par le serveur qui reçoit leur courrier |
| Crochet « Before User Created » | Supabase › Authentication › Auth Hooks, type HTTPS, vers `https://nexoracoding.com/api/auth/avant-inscription` | Toute inscription avec une adresse jetable, **quel que soit le chemin** : formulaire, script qui parle directement à Supabase, Google, GitHub |
| Confirmation de l'adresse | Supabase › Authentication › Sign In / Providers › Email › « Confirm email » | Les adresses inventées : il faut ouvrir le lien reçu |

### `SUPABASE_AUTH_HOOK_SECRET`, sur Vercel

Le secret du crochet, généré par Supabase (`v1,whsec_…`) au moment de créer
le crochet. Notre route s'en sert pour vérifier que l'appel vient bien de
Supabase.

- **Sans elle**, ou avec une valeur qui ne correspond plus, la route répond
  401 et Supabase **refuse toutes les inscriptions**. Si on régénère le secret
  dans Supabase, il faut le recopier aussitôt dans Vercel puis redéployer.
- Pour couper le crochet en urgence : le désactiver dans Supabase › Auth
  Hooks. Les inscriptions repassent alors sans ce contrôle ; la liste et le
  blocage des crédits gratuits continuent de jouer.
- Un refus se renvoie en **200** avec `{ error: { http_code, message } }` :
  une réponse 400 est prise par Supabase pour une panne du crochet, et la
  personne lit « Invalid payload sent to hook ».

### L'envoi des mails, chez Resend

La confirmation et le « mot de passe oublié » partent de
`noreply@nexoracoding.com` par Resend : Supabase › Authentication › Emails ›
SMTP Settings (`smtp.resend.com`, port 587, identifiant `resend`, mot de passe
= la clé Resend « Sending access » limitée à `nexoracoding.com`).

Le 24 décembre 2026, la clé enregistrée là n'était plus valide : **aucun mail
ne partait**, sans que rien ne le signale. Pour vérifier en une commande
(envoie un « mot de passe oublié » au compte de test) :

```bash
curl -s -X POST "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/recover" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY" -H "content-type: application/json" \
  -d '{"email":"kemzangbryan+tests@gmail.com"}'
```

`{}` : le mail est parti. « Error sending recovery email » : la clé SMTP est à
remplacer. Limite d'envoi : 100 mails par heure (Authentication › Rate Limits).

### Si la base ne répond plus

Le 24 décembre 2026 au soir, la base Postgres du projet (forfait gratuit,
instance NANO) n'acceptait plus aucune connexion pendant près d'une heure,
CPU et mémoire normaux : panne côté Supabase (« Fault: platform »). Le
« Fast database reboot » n'a pas suffi ; **Settings › General › Restart
project** l'a remise en route en quelques minutes.

## Un nouvel utilisateur dit qu'il n'a pas ses crédits

1. Le message ci-dessus s'affiche : lui demander de mettre à jour Nexora
   (2.1.7 ou plus sous IntelliJ), de se déconnecter puis de se reconnecter
   depuis l'éditeur. Sous IntelliJ, redémarrer après la mise à jour suffit. Le déblocage prend une minute environ.
2. Le message parle d'une adresse temporaire : il lui faut une adresse normale.
3. Le message dit seulement que les crédits ne sont pas disponibles sur ce
   compte : c'est la limite par ordinateur. Elle est volontairement peu
   expliquée à l'utilisateur.

Pour voir les ordinateurs liés à un compte, dans l'éditeur SQL de Supabase :

```sql
select m.machine_id, m.created_at, p.free_quota_blocked
from auth.users u
left join machine_accounts m on m.user_id = u.id
left join user_profiles p on p.id = u.id
where u.email = 'client@exemple.com';
```

Aucun `machine_id` : le compte ne s'est jamais connecté depuis un éditeur ou la
CLI avec une version qui transmet l'identifiant.

## Entretien

`npm run maj:jetables` rafraîchit la liste des adresses jetables.
