-- Clefs fournisseur apportees par une equipe (BYOK).
--
-- Une entreprise qui a deja un contrat Anthropic ne veut pas racheter des
-- jetons a travers nous. Elle veut apporter sa clef, et nous payer pour
-- l'outil et les controles — equipe, audit, politique de modeles, plafonds.
-- C'est aussi la reponse a « ou partent nos donnees » : elles partent chez
-- un fournisseur avec qui ils ont deja signe.
--
-- Pour nous, cela retire le cout des jetons sur les clients les plus lourds,
-- ceux-la memes ou la marge devenait nulle.
--
-- EN CONTREPARTIE, nous devenons depositaires des clefs d'autres
-- entreprises. Le secret n'est donc jamais stocke en clair : AES-256-GCM,
-- clef maitresse dans l'environnement et jamais en base (voir lib/byok.ts).
-- Qui vole cette table sans l'environnement n'a rien.

create table if not exists org_provider_keys (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  organization_id  uuid not null references organizations (id) on delete cascade,

  -- 'Anthropic', 'Google', 'DeepSeek', 'OpenRouter' — le champ `provider` de
  -- lib/models.ts. Chaine libre plutot qu'enumeration : ajouter un
  -- fournisseur ne doit pas exiger une migration.
  provider         text not null,

  -- Nom donne par l'equipe : « production », « equipe data ». Sert a
  -- distinguer ses propres clefs, pas au routage.
  label            text,

  -- iv.tag.chiffre, en base64url. Jamais le secret.
  secret_encrypted text not null,

  -- Les quatre derniers caracteres, seule partie renvoyee a un navigateur :
  -- assez pour reconnaitre une clef, inutile pour s'en servir.
  last4            text not null,

  created_by       uuid references auth.users (id) on delete set null,
  is_active        boolean not null default true
);

-- UNE SEULE clef active par fournisseur et par equipe.
--
-- Les rotations laissent les anciennes lignes en place, desactivees, pour
-- que le journal d'audit reste lisible. Mais le routage ne doit jamais avoir
-- a choisir entre deux clefs actives : « laquelle a servi ? » est exactement
-- la question qu'on ne veut pas se poser apres un incident.
create unique index if not exists org_provider_keys_active_idx
  on org_provider_keys (organization_id, provider)
  where is_active;

create index if not exists org_provider_keys_org_idx
  on org_provider_keys (organization_id, created_at desc);

alter table org_provider_keys enable row level security;

-- Aucune politique : seule la clef de service lit et ecrit. Les clefs des
-- clients ne doivent jamais etre atteignables depuis un navigateur, meme
-- chiffrees — et PostgREST exposerait la colonne.

comment on column org_provider_keys.secret_encrypted is
  'AES-256-GCM, format iv.tag.chiffre en base64url. La clef maitresse vit '
  'dans BYOK_ENCRYPTION_KEY, jamais en base.';
