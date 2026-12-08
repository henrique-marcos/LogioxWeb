-- ------------------------------------------------------------------------------------------
-- LOGIOX — BASE DE DADOS COMPLETA (um só ficheiro)
-- Para um projeto Supabase NOVO/VAZIO. Corre tudo de uma vez no SQL Editor
--
-- ANTES de correr:
--   Authentication -> Users -> Add user -> Create new user
--     Email: admin@logiox.invalid | Password: forte e única
--     Marcar "Auto Confirm User"
--
-- Conteúdo: parte 1 esquema, RLS e relatórios; parte 2 versão do jogo; parte 3 perfil do admin
-- (A secção 3 pode ser corrida outra vez sem problema.)
-- --------------------------------------------------------------------------------------------

-- --------- PARTE 1 - ESQUEMA, SEGURANÇA E RELATÓRIOS ------------

-- LOGIOX — esquema base (admin -> instituições -> utentes -> sessões)
-- Executar no Supabase: SQL Editor (ou `supabase db push`)
-- =====================================================================

create extension if not exists pgcrypto;

create type public.user_role as enum ('admin', 'institution', 'utente');

-- Tabelas
create table public.institutions (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  contact_email text check (contact_email is null or char_length(contact_email) <= 200),
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  role           public.user_role not null,
  institution_id uuid references public.institutions (id) on delete cascade,
  username       text not null unique
                   check (username = lower(username) and username ~ '^[a-z0-9._-]{3,32}$'),
  full_name      text not null check (char_length(full_name) between 2 and 120),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  -- admin nunca tem instituição; instituição e utente têm sempre
  constraint profiles_role_institution_chk check (
    (role = 'admin' and institution_id is null)
    or (role in ('institution', 'utente') and institution_id is not null)
  )
);
create index profiles_institution_idx on public.profiles (institution_id);

-- Dados do utente que o próprio utente NÃO consegue ler
create table public.utentes (
  id         uuid primary key references public.profiles (id) on delete cascade,
  birth_date date check (birth_date is null or birth_date between date '1900-01-01' and current_date),
  notes      text check (notes is null or char_length(notes) <= 2000)
);

create table public.game_sessions (
  id               uuid primary key default gen_random_uuid(),
  utente_id        uuid not null references public.profiles (id) on delete cascade,
  institution_id   uuid not null references public.institutions (id) on delete cascade,
  game_key         text not null check (game_key ~ '^[A-Za-z0-9_-]{1,50}$'),
  started_at       timestamptz not null,
  ended_at         timestamptz not null,
  duration_seconds integer not null check (duration_seconds between 0 and 14400),
  score            integer not null default 0 check (score between 0 and 1000000),
  correct_count    integer not null default 0 check (correct_count between 0 and 100000),
  error_count      integer not null default 0 check (error_count between 0 and 100000),
  level            integer not null default 0 check (level between 0 and 1000),
  metrics          jsonb not null default '{}'::jsonb check (octet_length(metrics::text) <= 8000),
  created_at       timestamptz not null default now(),
  constraint game_sessions_time_chk check (ended_at >= started_at)
);
create index game_sessions_utente_idx      on public.game_sessions (utente_id, started_at desc);
create index game_sessions_institution_idx on public.game_sessions (institution_id, started_at desc);
create index game_sessions_game_idx        on public.game_sessions (game_key);

-- ---------------------------------------------------------------------
-- Funções auxiliares (schema "private": não ficam expostas na API)
-- Devolvem null se o utilizador ou a sua instituição estiverem desativados.
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.my_role()
returns public.user_role
language sql stable security definer set search_path = ''
as $$
  select p.role
  from public.profiles p
  left join public.institutions i on i.id = p.institution_id
  where p.id = auth.uid()
    and p.active
    and (p.institution_id is null or i.active)
$$;

create or replace function private.my_institution_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.institution_id
  from public.profiles p
  left join public.institutions i on i.id = p.institution_id
  where p.id = auth.uid()
    and p.active
    and (p.institution_id is null or i.active)
$$;

create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.my_role() = 'admin', false)
$$;

-- A sessão pertence SEMPRE a quem a insere (o cliente não pode forjar o dono)
create or replace function private.set_session_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.utente_id      := auth.uid();
  new.institution_id := private.my_institution_id();
  return new;
end $$;

create trigger game_sessions_set_owner
  before insert on public.game_sessions
  for each row execute function private.set_session_owner();

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------
-- Permissões de tabela (mínimas) + RLS
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

-- A Edge Function usa a service_role: garantir acesso mesmo que o projeto tenha
-- "Grant API access to new tables automatically" desligado.
grant all on all tables in schema public to service_role;

grant select         on public.profiles      to authenticated;
grant select         on public.institutions  to authenticated;
grant select, update on public.utentes       to authenticated;
grant select, insert on public.game_sessions to authenticated;
-- Escritas em profiles/institutions e insert/delete em utentes: só via Edge Function (service role)

alter table public.institutions  enable row level security;
alter table public.profiles      enable row level security;
alter table public.utentes       enable row level security;
alter table public.game_sessions enable row level security;

-- institutions
create policy institutions_select_admin on public.institutions
  for select to authenticated using (private.is_admin());
create policy institutions_select_own on public.institutions
  for select to authenticated using (id = private.my_institution_id());

-- profiles (o admin NÃO vê utentes: minimização de dados)
create policy profiles_select_self on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_select_admin on public.profiles
  for select to authenticated using (private.is_admin() and role <> 'utente');
create policy profiles_select_institution on public.profiles
  for select to authenticated using (
    private.my_role() = 'institution'
    and role = 'utente'
    and institution_id = private.my_institution_id()
  );

-- utentes (notas / data de nascimento: só a instituição dona)
create policy utentes_select_institution on public.utentes
  for select to authenticated using (
    private.my_role() = 'institution'
    and exists (select 1 from public.profiles p
                where p.id = utentes.id and p.institution_id = private.my_institution_id())
  );
create policy utentes_update_institution on public.utentes
  for update to authenticated
  using (
    private.my_role() = 'institution'
    and exists (select 1 from public.profiles p
                where p.id = utentes.id and p.institution_id = private.my_institution_id())
  )
  with check (
    private.my_role() = 'institution'
    and exists (select 1 from public.profiles p
                where p.id = utentes.id and p.institution_id = private.my_institution_id())
  );

-- game_sessions: só utentes inserem; ninguém edita ou apaga pelo cliente
create policy sessions_insert_own on public.game_sessions
  for insert to authenticated
  with check (private.my_role() = 'utente' and utente_id = (select auth.uid()));
create policy sessions_select on public.game_sessions
  for select to authenticated using (
    utente_id = (select auth.uid())
    or (private.my_role() = 'institution' and institution_id = private.my_institution_id())
  );

-- ---------------------------------------------------------------------
-- RPCs de leitura
-- ---------------------------------------------------------------------

-- Admin: visão geral das instituições (sem dados individuais de utentes)
create or replace function public.institution_overview()
returns table (
  id uuid, name text, active boolean, contact_email text, created_at timestamptz,
  login_user_id uuid, login_username text, utentes_count bigint, last_activity timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select i.id, i.name, i.active, i.contact_email, i.created_at,
      (select p.id from public.profiles p
        where p.institution_id = i.id and p.role = 'institution' limit 1),
      (select p.username from public.profiles p
        where p.institution_id = i.id and p.role = 'institution' limit 1),
      (select count(*) from public.profiles p
        where p.institution_id = i.id and p.role = 'utente'),
      (select max(s.started_at) from public.game_sessions s where s.institution_id = i.id)
    from public.institutions i
    order by i.name;
end $$;

-- Instituição: lista dos seus utentes (RLS filtra automaticamente)
create or replace function public.institution_utentes()
returns table (
  id uuid, username text, full_name text, active boolean, created_at timestamptz,
  birth_date date, notes text, last_played_at timestamptz, sessions_30d bigint
)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.username, p.full_name, p.active, p.created_at, u.birth_date, u.notes,
    (select max(s.started_at) from public.game_sessions s where s.utente_id = p.id),
    (select count(*) from public.game_sessions s
      where s.utente_id = p.id and s.started_at >= now() - interval '30 days')
  from public.profiles p
  left join public.utentes u on u.id = p.id
  where p.role = 'utente'
  order by p.full_name
$$;

-- Relatório de um utente: período atual vs. período anterior do mesmo tamanho
create or replace function public.utente_report(p_utente_id uuid, p_days int default 30)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  d       int         := least(greatest(coalesce(p_days, 30), 1), 365);
  t_mid   timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
  t_start timestamptz := now() - make_interval(days => 2 * least(greatest(coalesce(p_days, 30), 1), 365));
  result  jsonb;
begin
  with cur as (
    select * from public.game_sessions
    where utente_id = p_utente_id and started_at >= t_mid
  ),
  prev as (
    select * from public.game_sessions
    where utente_id = p_utente_id and started_at >= t_start and started_at < t_mid
  ),
  keys as (
    select game_key from cur union select game_key from prev
  ),
  per_game as (
    select k.game_key,
      (select count(*) from cur c where c.game_key = k.game_key)                                   as sessions,
      (select coalesce(sum(c.duration_seconds), 0) from cur c where c.game_key = k.game_key)       as seconds,
      (select round(avg(c.score)::numeric, 1) from cur c where c.game_key = k.game_key)            as avg_score,
      (select max(c.score) from cur c where c.game_key = k.game_key)                               as best_score,
      (select max(c.level) from cur c where c.game_key = k.game_key)                               as max_level,
      (select round(100.0 * sum(c.correct_count) / nullif(sum(c.correct_count) + sum(c.error_count), 0), 1)
         from cur c where c.game_key = k.game_key)                                                 as accuracy,
      (select count(*) from prev p where p.game_key = k.game_key)                                  as prev_sessions,
      (select round(avg(p.score)::numeric, 1) from prev p where p.game_key = k.game_key)           as prev_avg_score,
      (select round(100.0 * sum(p.correct_count) / nullif(sum(p.correct_count) + sum(p.error_count), 0), 1)
         from prev p where p.game_key = k.game_key)                                                as prev_accuracy
    from keys k
  )
  select jsonb_build_object(
    'period_days', d,
    'generated_at', now(),
    'totals', jsonb_build_object(
      'sessions',    (select count(*) from cur),
      'seconds',     (select coalesce(sum(duration_seconds), 0) from cur),
      'active_days', (select count(distinct (started_at at time zone 'Europe/Lisbon')::date) from cur)
    ),
    'games', coalesce((select jsonb_agg(to_jsonb(g) order by g.game_key) from per_game g), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', x.day, 'sessions', x.n, 'seconds', x.secs) order by x.day)
      from (
        select (started_at at time zone 'Europe/Lisbon')::date as day,
               count(*) as n, sum(duration_seconds) as secs
        from cur group by 1
      ) x
    ), '[]'::jsonb)
  ) into result;

  return result;
end $$;

revoke all on function public.institution_overview()           from public, anon;
revoke all on function public.institution_utentes()            from public, anon;
revoke all on function public.utente_report(uuid, int)         from public, anon;
grant execute on function public.institution_overview()        to authenticated;
grant execute on function public.institution_utentes()         to authenticated;
grant execute on function public.utente_report(uuid, int)      to authenticated;

-- =============== PARTE 2 - VERSÃO DO JOGO NAS SESSÕES ========================

-- Regista com que versão do jogo cada sessão foi jogada (útil ao comparar versões).
alter table public.game_sessions
  add column if not exists game_version text
  check (game_version is null or game_version ~ '^[A-Za-z0-9._-]{1,30}$');

-- =============== PARTE 3 - PERFIL DO ADMIN (dono da Logiox) ==================
-- Exige o utilizador admin@logiox.invalid já criado em Authentication.

insert into public.profiles (id, role, username, full_name)
select id, 'admin', split_part(email, '@', 1), 'Administrador Logiox'
from auth.users
where email = 'admin@logiox.invalid'
on conflict (id) do nothing;
