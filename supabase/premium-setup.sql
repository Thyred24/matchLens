-- MatchLens memberships, free-plan unlocks, personal/community picks, Premium requests and match-day e-mails.
-- Additive and backward compatible: run once in Supabase SQL Editor AFTER supabase/auth-setup.sql.
-- It does not modify app_state (football data, forecasts) in any way.

alter table public.app_users add column if not exists plan text not null default 'free';
alter table public.app_users add column if not exists plan_source text;
alter table public.app_users add column if not exists plan_expires_at timestamptz;
alter table public.app_users add column if not exists signup_plan text not null default 'free';
alter table public.app_users add column if not exists badges jsonb not null default '[]'::jsonb;
alter table public.app_users add column if not exists favorite_team text;
alter table public.app_users add column if not exists notify_match_day boolean not null default true;
alter table public.app_users add column if not exists follow_teams jsonb not null default '[]'::jsonb;
alter table public.app_users add column if not exists follow_leagues jsonb not null default '[]'::jsonb;
do $$ begin
  alter table public.app_users add constraint app_users_plan_check check (plan in ('free', 'premium'));
exception when duplicate_object then null; end $$;

create table if not exists public.app_unlocks (
  user_id uuid not null references public.app_users (id) on delete cascade,
  match_id text not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, match_id)
);
create index if not exists app_unlocks_day_idx on public.app_unlocks (user_id, day);

create table if not exists public.app_picks (
  id uuid primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  match_id text not null,
  kind text not null check (kind in ('main', 'risk', 'own')),
  market text not null,
  label text,
  note text,
  competition text,
  home text,
  away text,
  match_date date,
  kickoff timestamptz,
  model_p double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'won', 'lost', 'void')),
  evaluated_at timestamptz,
  home_goals integer,
  away_goals integer,
  unique (user_id, match_id, kind)
);
create index if not exists app_picks_user_idx on public.app_picks (user_id, match_date desc);
create index if not exists app_picks_status_idx on public.app_picks (status);

create table if not exists public.app_plan_requests (
  id uuid primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references public.app_users (id) on delete cascade,
  user_email text,
  user_name text,
  source text,
  status text not null default 'open' check (status in ('open', 'approved', 'rejected')),
  resolved_at timestamptz,
  resolved_by text,
  note text
);
create index if not exists app_plan_requests_created_idx on public.app_plan_requests (created_at desc);

create table if not exists public.app_notifications (
  user_id uuid not null references public.app_users (id) on delete cascade,
  match_id text not null,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, match_id, kind)
);

-- Server-only access, like the account tables.
alter table public.app_unlocks enable row level security;
alter table public.app_picks enable row level security;
alter table public.app_plan_requests enable row level security;
alter table public.app_notifications enable row level security;
revoke all on table public.app_unlocks, public.app_picks, public.app_plan_requests, public.app_notifications from anon, authenticated;
grant select, insert, update, delete on table public.app_unlocks, public.app_picks, public.app_plan_requests, public.app_notifications to service_role;
-- Account deletion from the admin panel needs DELETE on these existing tables too.
grant delete on table public.app_users, public.app_password_resets to service_role;
