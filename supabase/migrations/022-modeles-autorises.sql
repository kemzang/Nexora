-- Controle centralise des modeles : l'equipe choisit ce que ses membres
-- peuvent utiliser.
--
-- La page entreprise promet « centralised model access » depuis sa
-- publication, et rien ne l'implementait. C'est pourtant une demande
-- concrete, pas du confort : une equipe veut pouvoir interdire le modele le
-- plus cher pour tenir son budget, ou restreindre a un fournisseur donne
-- quand sa politique interne l'exige.

-- NULL = aucune restriction : tous les modeles du plan restent disponibles.
--
-- NULL et non un tableau contenant tout : la liste des modeles bouge
-- (Gemini a change deux fois de nom en 2026). Une equipe qui n'a jamais rien
-- restreint ne doit pas se retrouver privee d'un modele ajoute apres coup
-- parce qu'une liste figee en base ne le contient pas. L'absence de choix
-- doit rester l'absence de choix, pas une photographie du catalogue du jour.
alter table organizations
  add column if not exists allowed_models text[];

-- Un tableau vide n'aurait pas de sens : il interdirait tout et rendrait le
-- produit inutilisable pour l'equipe entiere, sans message comprehensible.
-- Qui veut tout couper suspend l'organisation.
alter table organizations
  drop constraint if exists organizations_allowed_models_non_vide;
alter table organizations
  add constraint organizations_allowed_models_non_vide
    check (allowed_models is null or array_length(allowed_models, 1) >= 1);
