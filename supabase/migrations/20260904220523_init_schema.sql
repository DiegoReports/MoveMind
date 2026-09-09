-- T011 — Schema inicial: profiles, friendships, sessions, incentives + bucket voice-incentives.
-- Plan 001 §4. Sem RLS ainda (T012, tarefa separada) — tabelas ficam fechadas por padrão
-- (RLS habilitado, sem policy) até a T012 definir as regras de acesso.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  -- Nome de torcida do #Bora! (constitution §2.4). NULL = app usa o primeiro nome de
  -- display_name como fallback; só grava aqui quando o usuário customiza.
  nome_de_torcida text,
  avatar_url text,
  tema text not null default 'minimalista' check (tema in ('minimalista', 'esportivo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Perfil do usuário (constitution §6). tema espelha o ThemeId de src/theme (T006).';

alter table public.profiles enable row level security;

create function public.set_updated_at() returns trigger
  language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- friendships
-- ---------------------------------------------------------------------------
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceito')),
  created_at timestamptz not null default now(),
  constraint friendships_no_self_friend check (user_id <> friend_id),
  constraint friendships_unique_pair unique (user_id, friend_id)
);

comment on table public.friendships is
  'Uma linha por sentido do pedido (user_id = quem pediu). status=aceito nos dois sentidos '
  '(ou em qualquer um, conforme a T012 definir) = amizade ativa para RLS de sessions/incentives.';

create index friendships_user_id_idx on public.friendships (user_id);
create index friendships_friend_id_idx on public.friendships (friend_id);

alter table public.friendships enable row level security;

-- ---------------------------------------------------------------------------
-- sessions
-- ---------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.profiles (id) on delete cascade,
  activity_type text not null
    check (activity_type in ('corrida', 'bike', 'trilha', 'caminhada', 'musculacao', 'natacao')),
  -- Máquina de estados da sessão ao vivo (constitution §7.5 / plan §5).
  state text not null default 'iniciando'
    check (state in ('iniciando', 'ativa', 'pausada', 'travada', 'encerrando', 'encerrada')),
  started_at timestamptz,
  ended_at timestamptz,
  distance_meters numeric,
  duration_seconds integer,
  pace_seconds_per_km numeric,
  created_at timestamptz not null default now()
);

comment on table public.sessions is
  'Sessão ao vivo/histórico (plan §4). Persistida ao encerrar (T025); métricas calculadas '
  'no cliente a partir de expo-location, nunca aqui.';

create index sessions_athlete_id_idx on public.sessions (athlete_id);
create index sessions_state_idx on public.sessions (state);

alter table public.sessions enable row level security;

-- ---------------------------------------------------------------------------
-- incentives
-- ---------------------------------------------------------------------------
create table public.incentives (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('voz', 'som', 'bora')),
  -- payload: {"url": "..."} para voz (Storage voice-incentives/), {"soundId": "..."} para som,
  -- null para bora (plan §3.2/§4) — validado a nível de app, não de check constraint.
  payload jsonb,
  created_at timestamptz not null default now()
);

comment on table public.incentives is
  'Fonte de verdade do contador/Resumo (plan §3.3). Broadcast em tempo real é caminho separado, '
  'best-effort — esta tabela é o registro persistido.';

create index incentives_session_id_idx on public.incentives (session_id);
create index incentives_recipient_id_idx on public.incentives (recipient_id);

alter table public.incentives enable row level security;

-- ---------------------------------------------------------------------------
-- Storage: bucket para os áudios de incentivo por voz (≤10s, retenção curta — constitution §6).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('voice-incentives', 'voice-incentives', false)
on conflict (id) do nothing;
