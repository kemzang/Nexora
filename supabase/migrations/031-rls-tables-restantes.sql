-- Six tables n'avaient pas la securite par ligne (RLS) dans les migrations.
--
-- La cle « anon » de Supabase est publique par construction : le site la
-- sert sur /api/config et l'embarque dans chaque page. Une table sans RLS
-- est donc lisible — et inscriptible — par n'importe qui avec cette cle,
-- directement sur l'API REST de Supabase, sans passer par nos routes :
-- demandes Enterprise (noms, e-mails, societes), membres et invitations
-- des equipes (dont les jetons d'invitation), candidatures, evenements de
-- webhook.
--
-- Toutes nos routes lisent ces tables avec la cle de service, qui ignore
-- RLS. Activer RLS SANS politique ferme donc l'acces public sans rien
-- changer a nos routes.
--
-- Idempotent : sans effet si RLS est deja actif en production.

alter table if exists public.enterprise_leads      enable row level security;
alter table if exists public.organization_invites  enable row level security;
alter table if exists public.organization_members  enable row level security;
alter table if exists public.organizations         enable row level security;
alter table if exists public.startup_applications  enable row level security;
alter table if exists public.webhook_events        enable row level security;
