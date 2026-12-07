-- Same layout as the Supabase schema (supabase/migrations), so the data can
-- move there later with a plain copy. "accounts" stands in for auth.users.

create table accounts (
  id uuid primary key,
  secret_hash text not null,
  created_at timestamptz not null default now()
);

create table spaces (
  id uuid primary key,
  created_at timestamptz not null default now()
);

create table space_members (
  space_id uuid not null references spaces (id) on delete cascade,
  user_id uuid not null references accounts (id) on delete cascade,
  joined_at timestamptz not null default now(),
  read_seq bigint not null default 0,
  primary key (space_id, user_id)
);

create index space_members_user_idx on space_members (user_id);

create table space_invites (
  token_hash text primary key,
  space_id uuid not null references spaces (id) on delete cascade,
  created_by uuid not null references accounts (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create index space_invites_space_idx on space_invites (space_id);

create table events (
  seq bigint generated always as identity primary key,
  space_id uuid not null references spaces (id) on delete cascade,
  client_id uuid not null unique,
  author uuid references accounts (id) on delete set null,
  body text not null check (length(body) between 1 and 65536),
  quiet boolean not null default false,
  created_at timestamptz not null default now()
);

create index events_space_seq_idx on events (space_id, seq);

create table push_targets (
  endpoint text primary key check (length(endpoint) between 1 and 2048),
  user_id uuid not null references accounts (id) on delete cascade,
  kind text not null check (kind in ('web', 'expo')),
  keys jsonb,
  created_at timestamptz not null default now()
);

create index push_targets_user on push_targets (user_id);

create table push_throttle (
  user_id uuid primary key references accounts (id) on delete cascade,
  last_sent timestamptz not null
);
