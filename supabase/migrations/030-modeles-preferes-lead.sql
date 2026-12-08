-- Les modeles que l'equipe souhaite utiliser, demandes dans le formulaire
-- Enterprise.
--
-- Ils decident du cout par siege : une equipe qui vise Claude sur tout son
-- volume ne se chiffre pas comme une equipe qui apporte sa propre clef. La
-- reponse arrivait jusqu'ici dans le champ libre, quand elle arrivait.
--
-- `text[]` et non une table de liaison : la liste fermee tient en quatre
-- valeurs, elle n'est jamais jointe, et `ides` comme `requirements` sont
-- deja stockes ainsi dans cette meme table.
alter table enterprise_leads
  add column if not exists preferred_models text[] not null default '{}';

comment on column enterprise_leads.preferred_models is
  'Valeurs permises : claude, gemini, deepseek, byok. Filtre cote serveur.';
