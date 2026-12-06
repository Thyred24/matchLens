-- MatchLens: Supabase mirror of the local SportScore database (data/football.sqlite), for serverless hosting.
-- Same columns as the SQLite table. Run once in Supabase SQL Editor. Server-only access.

create table if not exists public.football_matches (
  provider text not null,
  external_id text not null,
  match_id text not null unique,
  competition_id integer not null,
  competition text not null,
  season integer not null,
  kickoff text not null,
  round text,
  status_code text not null,
  status text not null,
  home_team_id integer,
  home text not null,
  away_team_id integer,
  away text not null,
  home_goals integer,
  away_goals integer,
  source text not null,
  verified_source_url text,
  verified_at text,
  updated_at text not null,
  primary key (provider, external_id)
);
create index if not exists football_matches_kickoff_idx on public.football_matches (kickoff);
create index if not exists football_matches_competition_idx on public.football_matches (competition_id, season, kickoff);

create table if not exists public.football_sync_runs (
  id bigserial primary key,
  started_at timestamptz not null,
  completed_at timestamptz,
  season_list text not null default '',
  fixture_count integer not null default 0,
  result_count integer not null default 0,
  error text,
  origin text
);

alter table public.football_matches enable row level security;
alter table public.football_sync_runs enable row level security;
revoke all on table public.football_matches, public.football_sync_runs from anon, authenticated;
grant select, insert, update, delete on table public.football_matches, public.football_sync_runs to service_role;
grant usage, select on sequence public.football_sync_runs_id_seq to service_role;
