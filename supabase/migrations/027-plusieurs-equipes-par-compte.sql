-- Un compte peut appartenir a plusieurs equipes.
--
-- Jusqu'ici un index unique sur `user_id` seul l'interdisait. Un dirigeant
-- avec deux structures devait donc creer deux comptes Nexora, avec deux
-- adresses — et jongler entre eux dans son editeur.
--
-- La cle primaire (org_id, user_id) suffit a empecher les doublons dans une
-- meme equipe. L'index unique en plus ne protegeait rien : il imposait une
-- limite produit.
drop index if exists organization_members_user_unique;

-- ---------------------------------------------------------------------
-- Pour quelle equipe cette clef travaille-t-elle ?
--
-- C'est la question que posait l'appartenance multiple, et la seule reponse
-- praticable. L'extension n'envoie aucun identifiant d'equipe : elle
-- s'authentifie avec une clef. Si son porteur appartient a deux equipes,
-- rien dans la requete ne dit quel pot payer, quelle politique de modeles
-- appliquer, quel plafond verifier.
--
-- La clef, elle, accompagne deja chaque appel et porte deja des reglages —
-- echeance, liste d'adresses. Lui ajouter l'equipe permet d'avoir une clef
-- « client A » et une clef « client B », configurees dans deux projets
-- differents, sans rien changer dans l'extension.
--
-- L'alternative — une « equipe active » choisie dans le tableau de bord —
-- ne marche pas : elle est globale, donc inutilisable avec deux projets
-- ouverts en meme temps.
--
-- NULL = clef personnelle : elle suit l'equipe par defaut de son porteur,
-- ce qui est exactement le comportement actuel. Aucune clef existante ne
-- change de sens.
-- ---------------------------------------------------------------------
alter table api_keys
  add column if not exists organization_id uuid
    references organizations (id) on delete set null;

create index if not exists api_keys_org_idx
  on api_keys (organization_id)
  where organization_id is not null;

comment on column api_keys.organization_id is
  'Equipe dont cette clef consomme les credits. NULL = clef personnelle, '
  'qui suit l''equipe par defaut de son porteur.';
