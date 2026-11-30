-- Plafond mensuel par membre, dans une equipe.
--
-- Les credits d'une organisation sont mutualises : dix sieges font un seul
-- pot. C'est voulu — une equipe veut que ses credits aillent la ou le travail
-- se fait, pas qu'ils dorment sur le siege de quelqu'un en conges.
--
-- Mais rien n'empeche un seul membre de vider le pot des dix. Un agent laisse
-- tourner sur un gros depot, une boucle mal fermee, et l'equipe entiere est a
-- l'arret le 8 du mois sans que personne ait rien vu venir. L'administrateur
-- voyait deja la consommation par personne ; il ne pouvait rien en faire.

-- NULL = aucun plafond, et c'est le defaut.
--
-- Pas zero : zero voudrait dire « ce membre ne peut rien consommer », ce qui
-- est une intention legitime mais differente. Les deux doivent rester
-- distinguables, sinon on ne peut plus couper quelqu'un sans supprimer son
-- siege.
alter table organization_members
  add column if not exists monthly_credit_cap bigint;

alter table organization_members
  drop constraint if exists organization_members_cap_positif;
alter table organization_members
  add constraint organization_members_cap_positif
    check (monthly_credit_cap is null or monthly_credit_cap >= 0);

comment on column organization_members.monthly_credit_cap is
  'Credits que ce membre peut consommer par mois. NULL = aucun plafond, '
  '0 = acces coupe. Le pot commun de l''organisation reste la limite '
  'superieure dans tous les cas.';
