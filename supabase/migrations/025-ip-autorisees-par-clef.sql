-- Liste d'adresses autorisees, par clef API.
--
-- Une clef `nxr_` donne un acces complet aux credits de son porteur. Si elle
-- fuit — capture d'ecran, depot public, poste vole — le seul recours
-- aujourd'hui est de la revoquer, c'est-a-dire apres coup.
--
-- Une liste d'adresses la rend inutilisable ailleurs. C'est une demande
-- classique des services securite, et c'est surtout la seule protection qui
-- agit AVANT la fuite plutot qu'apres.

-- NULL = aucune restriction, et c'est le defaut. Pas un tableau vide : vide
-- signifierait « aucune adresse autorisee », donc une clef morte, et on ne
-- doit pas pouvoir se couper l'acces par une case laissee vide.
alter table api_keys
  add column if not exists allowed_ips text[];

alter table api_keys
  drop constraint if exists api_keys_allowed_ips_non_vide;
alter table api_keys
  add constraint api_keys_allowed_ips_non_vide
    check (allowed_ips is null or array_length(allowed_ips, 1) >= 1);

comment on column api_keys.allowed_ips is
  'Adresses ou prefixes CIDR autorises a utiliser cette clef. NULL = aucune '
  'restriction. Vide est interdit : ce serait une clef inutilisable creee '
  'par accident.';
