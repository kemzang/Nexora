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
