-- Journal d'audit : qui a fait quoi, quand, dans quelle organisation.
--
-- C'est la premiere question que pose le service securite d'une entreprise
-- qui envisage de payer 300 $/mois, et Nexora n'avait aucune reponse. Pas
-- de trace d'une invitation, d'un retrait de membre, d'un changement de
-- role, d'une clef API creee ou revoquee. Un administrateur ne pouvait ni
-- constater qu'un ancien collegue gardait un acces, ni dire quand il l'avait
-- perdu.

create table if not exists audit_log (
  id               bigint generated always as identity primary key,
  created_at       timestamptz not null default now(),

  -- Nul pour les actions hors organisation (un compte individuel qui cree
  -- une clef). La consultation par un administrateur filtre dessus.
  organization_id  uuid references organizations (id) on delete cascade,

  -- Qui a agi. La reference passe a NULL si le compte est supprime, mais
  -- `actor_email` reste : un journal qui perd l'identite de l'acteur des
  -- qu'il part ne sert a rien, et c'est precisement sur les partants qu'on
  -- enquete. L'adresse est donc FIGEE au moment de l'action, pas jointe.
  actor_id         uuid references auth.users (id) on delete set null,
  actor_email      text,

  -- Verbe en notation pointee : 'member.invited', 'member.removed',
  -- 'member.role_changed', 'key.created', 'key.revoked', 'org.created'.
  -- Une chaine libre plutot qu'une enumeration : ajouter un evenement ne
  -- doit pas exiger une migration, sinon on ne les ajoute pas.
  action           text not null,

  -- Sur quoi : l'adresse du membre concerne, le prefixe de la clef, le nom
  -- de l'equipe. Lisible tel quel dans l'interface, sans jointure.
  target           text,

  -- Le detail, libre. Ne JAMAIS y mettre de secret : une clef API en clair
  -- dans un journal consultable par tous les administrateurs d'une equipe
  -- serait pire que l'absence de journal.
  metadata         jsonb not null default '{}'::jsonb
);

-- La consultation se fait toujours « cette organisation, du plus recent au
-- plus ancien ».
create index if not exists audit_log_org_date_idx
  on audit_log (organization_id, created_at desc);

-- Et par acteur, pour repondre a « qu'a fait cette personne ».
create index if not exists audit_log_actor_idx
  on audit_log (actor_id, created_at desc);

alter table audit_log enable row level security;

-- Aucune politique : seule la clef de service lit et ecrit. La consultation
-- passe par l'API, qui verifie que le demandeur est administrateur de
-- l'organisation demandee.

-- ---------------------------------------------------------------------
-- Un journal modifiable n'est pas un journal.
--
-- La clef de service contourne RLS : sans ce garde, n'importe quel bout de
-- code applicatif — ou n'importe qui ayant mis la main sur cette clef —
-- pourrait reecrire l'historique, et c'est exactement ce qu'un attaquant
-- fait apres coup. Postgres refuse donc toute modification et toute
-- suppression, y compris a la clef de service.
--
-- La purge eventuelle se fera par une migration explicite, visible dans
-- l'historique du depot.
-- ---------------------------------------------------------------------
create or replace function audit_log_immuable()
returns trigger
language plpgsql
as $$
begin
  raise exception
    'audit_log est en ajout seul : % refuse (id %)', tg_op, old.id;
end;
$$;

drop trigger if exists audit_log_pas_de_modification on audit_log;
create trigger audit_log_pas_de_modification
  before update or delete on audit_log
  for each row execute function audit_log_immuable();
