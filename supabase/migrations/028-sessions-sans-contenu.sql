-- Synchronisation des sessions, sans leur contenu.
--
-- La route `/api/proxy/ide/sessions` lisait et ecrivait `session_id` et
-- `messages` sur `chat_sessions`, qui n'a jamais eu ni l'une ni l'autre.
-- PostgREST rejetait donc chaque appel, et `core.ts` avalait l'erreur en
-- silence — « cloud sync is best-effort ». La synchronisation n'a jamais
-- fonctionne, et personne ne s'en est apercu.
--
-- C'etait aussi, par accident, la seule raison pour laquelle notre promesse
-- publique tient : « nous n'ecrivons jamais vos prompts en base ». Un
-- correctif bien intentionne sur ces noms de colonnes l'aurait annulee le
-- jour meme, sans que rien ne le signale.
--
-- On repare donc la synchronisation SANS le contenu. L'utilisateur retrouve
-- la liste de ses sessions d'une machine a l'autre — titre, modele, nombre
-- de messages — et le texte ne quitte jamais son poste. La promesse devient
-- structurellement vraie au lieu d'etre vraie par hasard, et un test
-- (app/api/proxy/sans-retention.test.ts) l'empeche de redevenir fausse.
--
-- Deliberement PAS de colonne `messages`.

-- Identifiant de session cote client. Texte et non uuid : il vient de
-- l'editeur, et rien ne garantit sa forme.
alter table chat_sessions
  add column if not exists session_id text;

-- C'est la clef de reconciliation : un `upsert` par (compte, session) doit
-- mettre a jour la meme ligne a chaque sauvegarde, pas en empiler une par
-- frappe.
create unique index if not exists chat_sessions_user_session_idx
  on chat_sessions (user_id, session_id)
  where session_id is not null;

comment on column chat_sessions.session_id is
  'Identifiant de la session cote editeur. Le CONTENU des messages n''est '
  'jamais stocke : seuls le titre, le modele et le nombre de messages le '
  'sont. Voir la promesse de non-retention sur /privacy.';
