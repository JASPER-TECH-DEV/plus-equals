-- Encrypted files (photos, voice messages, documents).
-- Objects live under "<space id>/<random id>" and are already encrypted on the
-- device with a per-file key that only travels inside an encrypted event.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blobs', 'blobs', false, 31457280, array['application/octet-stream'])
on conflict (id) do nothing;

create function public.can_access_blob(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  folder text := split_part(p_name, '/', 1);
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_member(folder::uuid);
end;
$$;

revoke execute on function public.can_access_blob(text) from public, anon;
grant execute on function public.can_access_blob(text) to authenticated;

create policy "members read blobs" on storage.objects
  for select to authenticated
  using (bucket_id = 'blobs' and public.can_access_blob(name));

create policy "members upload blobs" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'blobs' and public.can_access_blob(name));

create policy "members delete blobs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'blobs' and public.can_access_blob(name));
