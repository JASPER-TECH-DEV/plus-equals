-- Spaces, members and the encrypted event log.
-- The server never sees names, codes, keys or content: only random ids,
-- ciphertext and timestamps.

create table public.spaces (
  id uuid primary key,
  created_at timestamptz not null default now()
);

create table public.space_members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  read_seq bigint not null default 0,
  primary key (space_id, user_id)
);

create index space_members_user_idx on public.space_members (user_id);

create table public.space_invites (
  token_hash text primary key,
  space_id uuid not null references public.spaces (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create index space_invites_space_idx on public.space_invites (space_id);

create table public.events (
  seq bigint generated always as identity primary key,
  space_id uuid not null references public.spaces (id) on delete cascade,
  client_id uuid not null unique,
  author uuid default auth.uid() references auth.users (id) on delete set null,
  body text not null check (length(body) between 1 and 65536),
  quiet boolean not null default false,
  created_at timestamptz not null default now()
);

create index events_space_seq_idx on public.events (space_id, seq);

-- Helpers ---------------------------------------------------------------

create function public.is_member(p_space uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members m
    where m.space_id = p_space and m.user_id = (select auth.uid())
  );
$$;

create function public.member_count(p_space uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.space_members where space_id = p_space;
$$;

revoke execute on function public.member_count(uuid) from public, anon, authenticated;

-- Row level security ----------------------------------------------------

alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;
alter table public.events enable row level security;

create policy "members read their spaces" on public.spaces
  for select to authenticated using (public.is_member(id));

create policy "members see who is in their spaces" on public.space_members
  for select to authenticated using (public.is_member(space_id));

create policy "members read events" on public.events
  for select to authenticated using (public.is_member(space_id));

create policy "members add their own events" on public.events
  for insert to authenticated
  with check (public.is_member(space_id) and author = (select auth.uid()));

-- Invites have no policies: they are only reachable through the functions below.

-- Functions -------------------------------------------------------------

create function public.create_space(p_space uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if exists (select 1 from public.spaces where id = p_space) then
    if public.is_member(p_space) then
      return;
    end if;
    raise exception 'space exists' using errcode = '23505';
  end if;
  insert into public.spaces (id) values (p_space);
  insert into public.space_members (space_id, user_id) values (p_space, me);
end;
$$;

create function public.create_invite(p_space uuid, p_token_hash text, p_ttl_seconds integer default 600)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  expires timestamptz := now() + make_interval(secs => least(greatest(p_ttl_seconds, 60), 3600));
begin
  if not public.is_member(p_space) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if public.member_count(p_space) >= 2 then
    raise exception 'space is full' using errcode = 'P0001';
  end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'bad token' using errcode = '22023';
  end if;
  delete from public.space_invites where space_id = p_space and used_at is null;
  insert into public.space_invites (token_hash, space_id, created_by, expires_at)
  values (p_token_hash, p_space, auth.uid(), expires);
  return expires;
end;
$$;

create function public.join_space(p_space uuid, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.space_invites;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if public.is_member(p_space) then
    return;
  end if;

  select * into invite
  from public.space_invites
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
    and space_id = p_space
  for update;

  if not found or invite.used_at is not null or invite.expires_at < now() then
    raise exception 'invite not valid' using errcode = 'P0002';
  end if;

  perform 1 from public.spaces where id = p_space for update;
  if public.member_count(p_space) >= 2 then
    raise exception 'space is full' using errcode = 'P0001';
  end if;

  insert into public.space_members (space_id, user_id) values (p_space, me);
  update public.space_invites set used_at = now() where token_hash = invite.token_hash;
end;
$$;

create function public.mark_read(p_space uuid, p_seq bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.space_members
  set read_seq = greatest(read_seq, p_seq)
  where space_id = p_space and user_id = (select auth.uid());
$$;

create function public.remove_partner(p_space uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member(p_space) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  delete from public.space_members where space_id = p_space and user_id <> auth.uid();
  delete from public.space_invites where space_id = p_space;
end;
$$;

-- Returns true when the caller was the last member and the space is gone.
create function public.leave_space(p_space uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.space_members where space_id = p_space and user_id = auth.uid();
  if public.member_count(p_space) = 0 then
    delete from public.spaces where id = p_space;
    return true;
  end if;
  return false;
end;
$$;

create function public.unread_total()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.space_members m
  join public.events e on e.space_id = m.space_id and e.seq > m.read_seq
  where m.user_id = (select auth.uid())
    and e.author is distinct from m.user_id
    and not e.quiet;
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_member(uuid),
  public.create_space(uuid),
  public.create_invite(uuid, text, integer),
  public.join_space(uuid, text),
  public.mark_read(uuid, bigint),
  public.remove_partner(uuid),
  public.leave_space(uuid),
  public.unread_total()
to authenticated;

-- Live updates go through RLS, so members only ever receive their own spaces.
alter publication supabase_realtime add table public.events, public.space_members;
