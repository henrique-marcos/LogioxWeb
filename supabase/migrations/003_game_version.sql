-- Regista com que versão do jogo cada sessão foi jogada (útil ao comparar versões).
alter table public.game_sessions
  add column if not exists game_version text
  check (game_version is null or game_version ~ '^[A-Za-z0-9._-]{1,30}$');
