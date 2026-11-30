-- Preuve de propriete d'un domaine, avant rattachement automatique.
--
-- `sso_domains` fait rejoindre une organisation a toute personne qui
-- s'inscrit avec une adresse du domaine. Aujourd'hui c'est un administrateur
-- de la plateforme qui saisit la valeur a la main, donc la verification,
-- c'est lui. Ca tient tant que l'integration est manuelle.
--
-- Ca ne tient plus le jour ou le SAML rend ce reglage libre-service — et le
-- SAML l'implique. Sans preuve, n'importe qui pourrait revendiquer
-- `grosse-entreprise.com` et absorber chaque nouvel inscrit de ce domaine :
-- voir son usage, lui appliquer sa politique de modeles, le compter dans son
-- equipe. Une faute de frappe sur `gmail.com` produirait le meme desastre
-- sans aucune intention malveillante.

create table if not exists org_domain_claims (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  organization_id uuid not null references organizations (id) on delete cascade,

  -- En minuscules, sans point final. Unique : deux organisations qui se
  -- disputent le meme domaine rendraient le rattachement imprevisible.
  domain          text not null unique,

  -- La valeur a publier en TXT sur `_nexora-verification.<domaine>`. Seul
  -- celui qui controle la zone DNS peut l'y mettre : c'est toute la preuve.
  token           text not null,

  verified_at     timestamptz,
  created_by      uuid references auth.users (id) on delete set null
);

create index if not exists org_domain_claims_org_idx
  on org_domain_claims (organization_id);

alter table org_domain_claims enable row level security;

-- ---------------------------------------------------------------------
-- Domaines publics : jamais revendicables.
--
-- Rattacher `gmail.com` a une organisation y verserait chaque nouvel
-- inscrit Gmail. Aucune preuve DNS n'est possible pour ces domaines, et
-- personne n'a de raison legitime de les revendiquer. La liste est courte
-- et volontairement incomplete : elle arrete les accidents, pas un
-- attaquant determine — c'est la verification DNS qui s'en charge.
-- ---------------------------------------------------------------------
create table if not exists public_email_domains (domain text primary key);

insert into public_email_domains (domain) values
  ('gmail.com'), ('googlemail.com'), ('outlook.com'), ('hotmail.com'),
  ('live.com'), ('msn.com'), ('yahoo.com'), ('yahoo.fr'), ('ymail.com'),
  ('icloud.com'), ('me.com'), ('mac.com'), ('aol.com'), ('proton.me'),
  ('protonmail.com'), ('gmx.com'), ('gmx.net'), ('mail.com'), ('zoho.com'),
  ('yandex.com'), ('yandex.ru'), ('qq.com'), ('163.com'), ('126.com'),
  ('naver.com'), ('orange.fr'), ('free.fr'), ('sfr.fr'), ('laposte.net'),
  ('wanadoo.fr'), ('hotmail.fr'), ('outlook.fr'), ('live.fr')
on conflict (domain) do nothing;

alter table public_email_domains enable row level security;
