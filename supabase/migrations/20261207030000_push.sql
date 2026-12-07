-- Where to send "something new" pings. A target belongs to one device account.
create table public.push_targets (
  endpoint   text primary key check (length(endpoint) between 1 and 2048),
  user_id    uuid not null references auth.users on delete cascade,
  kind       text not null check (kind in ('web', 'expo')),
  keys       jsonb,
  created_at timestamptz not null default now()
);

create index push_targets_user on public.push_targets (user_id);

alter table public.push_targets enable row level security;

create policy "own targets are visible" on public.push_targets
  for select to authenticated using (user_id = auth.uid());

-- Written only through the functions below, so an endpoint moves cleanly
-- between accounts on the same browser or phone.
create or replace function public.register_push(p_kind text, p_endpoint text, p_keys jsonb default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_targets (endpoint, user_id, kind, keys)
  values (p_endpoint, auth.uid(), p_kind, p_keys)
  on conflict (endpoint) do update set user_id = excluded.user_id, kind = excluded.kind, keys = excluded.keys, created_at = now();
end $$;

create or replace function public.unregister_push(p_endpoint text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_targets where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Last ping per recipient, so a burst of messages makes one notification.
create table public.push_throttle (
  user_id   uuid primary key references auth.users on delete cascade,
  last_sent timestamptz not null
);

alter table public.push_throttle enable row level security;

revoke all on public.push_targets, public.push_throttle from anon, authenticated;
grant select on public.push_targets to authenticated;
revoke all on function public.register_push(text, text, jsonb), public.unregister_push(text) from public, anon;
grant execute on function public.register_push(text, text, jsonb), public.unregister_push(text) to authenticated;
