-- L'index de la migration 028 ne pouvait pas servir a un upsert.
--
-- La 028 creait un index unique PARTIEL :
--
--   create unique index ... on chat_sessions (user_id, session_id)
--     where session_id is not null;
--
-- Postgres n'accepte un index partiel comme cible de ON CONFLICT que si la
-- requete repete son predicat (`on conflict (cols) where ...`). PostgREST
-- ne l'emet pas : il envoie `on_conflict=user_id,session_id` tout court, et
-- Postgres repond 42P10 — « there is no unique or exclusion constraint
-- matching the ON CONFLICT specification ».
--
-- Donc la synchronisation des sessions etait TOUJOURS cassee apres la 028.
-- Elle l'etait avant pour une autre raison — les colonnes n'existaient pas —
-- et on a remplace une panne silencieuse par une autre. Visible seulement
-- dans les journaux de production, parce que `core.ts` avale l'erreur :
-- « cloud sync is best-effort ».
--
-- Un index NON partiel convient, et ne perd rien : Postgres traite les NULL
-- comme distincts par defaut (NULLS DISTINCT), donc les lignes anciennes
-- sans `session_id` restent autorisees, en nombre quelconque par compte. Et
-- la route exige un `session_id` non vide depuis le debut
-- (`app/api/proxy/ide/sessions/route.ts`, « session_id required »), donc
-- aucune nouvelle ligne n'arrive avec NULL.
--
-- Ne PAS ajouter NULLS NOT DISTINCT : cela interdirait plus d'une ligne
-- ancienne par compte et ferait echouer la migration sur les donnees
-- existantes.

drop index if exists chat_sessions_user_session_idx;

create unique index if not exists chat_sessions_user_session_idx
  on chat_sessions (user_id, session_id);

comment on index chat_sessions_user_session_idx is
  'Cible du ON CONFLICT de /api/proxy/ide/sessions. Volontairement NON '
  'partiel : PostgREST n''emet pas le predicat d''un index partiel, et '
  'Postgres refuse alors l''upsert avec 42P10.';
