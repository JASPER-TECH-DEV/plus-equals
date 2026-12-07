# Moving from the own server to Supabase

The own server was built so this move needs nothing from the people using
the app. Their spaces, messages, files and unread counts stay the same.

## Why it works

- **Same tables.** `server/migrations` has the same layout as
  `supabase/migrations`. The only difference is that `accounts` takes the
  place of `auth.users`.
- **Same accounts.** Each phone signs in with a random id and secret. The
  secret is stored as a bcrypt hash, which is the format Supabase Auth uses
  for passwords. Each account is copied into `auth.users` with the same id
  and a made-up email (`<id>@device.invalid`). The phone then signs in with
  `signInWithPassword` using the id and secret it already has.
- **Same ids everywhere.** Space ids, event `client_id`s and file ids are
  made on the phone, so they don't change. Event `seq` numbers are copied
  as they are, so each phone's sync cursor stays valid.
- **The phone is told where to go.** The app asks the server's `/v1/config`
  on start. Once that names a Supabase project, the app remembers it and
  talks to Supabase from then on.

## Steps

1. **Set up the Supabase project.** Apply `supabase/migrations`, deploy the
   `notify` function, and create the `blobs` bucket.

2. **Freeze writes.** Set `READ_ONLY=true` in `server/.env` and restart the
   server. Phones can still read; anything they write waits in their outbox
   and is sent later.

3. **Copy accounts.** Run this on the Supabase database, with `accounts`
   loaded into a scratch table first (`pg_dump -t accounts --data-only`):

   ```sql
   insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                           email_confirmed_at, created_at, updated_at,
                           raw_app_meta_data, raw_user_meta_data)
   select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated',
          id || '@device.invalid', secret_hash, created_at, created_at, now(),
          '{"provider":"email","providers":["email"]}', '{}'
   from scratch.accounts;

   insert into auth.identities (id, user_id, provider_id, provider, identity_data,
                                created_at, updated_at)
   select gen_random_uuid(), id, id::text, 'email',
          jsonb_build_object('sub', id::text, 'email', id || '@device.invalid'),
          created_at, now()
   from scratch.accounts;
   ```

   Make sure **Confirm email** is off for the project.

4. **Copy the data.** Copy in this order: `spaces`, `space_members`,
   `space_invites`, `events`, `push_targets`. Use `pg_dump --data-only` for
   each table. `events.seq` is an identity column, so restore it with
   `overriding system value`. Then move the sequence past the highest value:

   ```sql
   select setval(pg_get_serial_sequence('public.events', 'seq'),
                 (select max(seq) from public.events));
   ```

5. **Copy the files.** Upload each `data/blobs/<space>/<file>` to the
   `blobs` bucket at the same path, `<space>/<file>`. The bytes are already
   encrypted, so copy them as they are.

6. **Check.** Compare row counts and file counts on both sides.

7. **Point phones at Supabase.** Set `MOVED_TO_SUPABASE_URL` and
   `MOVED_TO_SUPABASE_ANON_KEY` in `server/.env` and restart. Leave
   `READ_ONLY=true`. Each phone picks this up the next time it starts.

8. **Keep the old server up** for a few weeks, read-only, so phones that
   were off can still find out where to go. New app builds should also set
   the Supabase URL directly.

## Going back

Until step 7 nothing has changed for anyone. To undo, set `READ_ONLY=false`
and restart.
