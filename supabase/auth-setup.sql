-- MatchLens user accounts, audit log, feedback and password resets.
-- Additive and backward compatible: run once in Supabase SQL Editor after supabase/setup.sql.
-- It does not modify or drop the existing app_state table.

create table if not exists public.app_users (
  id uuid primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  session_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz,
  last_seen_at timestamptz
);
create index if not exists app_users_created_idx on public.app_users (created_at desc);

create table if not exists public.app_audit_log (
  id uuid primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  target_type text,
  target_id text,
  target_label text,
  details jsonb
);
create index if not exists app_audit_created_idx on public.app_audit_log (created_at desc);

create table if not exists public.app_feedback (
  id uuid primary key,
  created_at timestamptz not null default now(),
  user_id uuid,
  user_email text,
  kind text not null check (kind in ('feedback', 'error', 'reset_request')),
  message text not null,
  page text,
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_at timestamptz,
  resolved_by text,
  meta jsonb
);
create index if not exists app_feedback_created_idx on public.app_feedback (created_at desc);

create table if not exists public.app_password_resets (
  token_hash text primary key,
  user_id uuid not null references public.app_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid
);

-- Only the server (service_role / secret key) may read or write these tables.
alter table public.app_users enable row level security;
alter table public.app_audit_log enable row level security;
alter table public.app_feedback enable row level security;
alter table public.app_password_resets enable row level security;
revoke all on table public.app_users, public.app_audit_log, public.app_feedback, public.app_password_resets from anon, authenticated;
grant select, insert, update on table public.app_users, public.app_audit_log, public.app_feedback, public.app_password_resets to service_role;
