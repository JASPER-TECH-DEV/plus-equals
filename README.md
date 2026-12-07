# Plus Equals

A calculator that works like any other. Type a code and press **=**, and it
opens a private space shared by exactly two people: chat, voice messages,
photos, notes and files, all end-to-end encrypted.

First release targets: an Android APK and an installable web app (PWA). Both
show up as **Calculator**.

Website: [plusequals.nebras.space](https://plusequals.nebras.space)

> **Status: early.** The encryption is built from well-known, reviewed
> primitives (scrypt, XChaCha20-Poly1305), but the app itself has not had an
> independent security audit. The disguise hides a space from a glance at the
> phone, not from someone who already knows what to look for.

## Using it

| Do this | To |
|---|---|
| Type a code, press **=** | Open the space with that code |
| Type a new code (4–12 digits), hold **=** | Create a space, or join your partner's |
| Tap the calculator icon in a space | Hide it again |
| Lay the phone face down | Hide it instantly |

A wrong code shows nothing: the calculator just calculates. When your partner
adds something, the display shows a small **M**, like a calculator with a
number in memory. With alerts on, the phone shows *Calculator · Calculation
complete* and nothing else.

### Inside a space

- **Chat**: replies, delete for both, photos, files, voice messages up to 5 minutes, sent and seen ticks
- **Gallery**: shared photos, including the ones sent in chat
- **Notes**: shared notes that save as you type
- **Files**: shared documents up to 25 MB
- **Activity**: what your partner did and when (opened the space, sent, edited, deleted)
- **Settings**: name and colour, invite or remove your partner, alerts, change code, delete

## Development

```bash
npm install
cp .env.example .env.local     # leave empty to keep spaces on the device only
npm run db:start               # local Supabase in Docker (optional)
npm run web                    # browser
npm run android                # development build on a device or emulator
```

Checks, also run by CI on every push:

```bash
npm run typecheck
npm run lint
npm test
npm run test:backend           # needs the local Supabase stack
cd server && npm test          # own server, no database needed
```

To try the app against the own server without Postgres, run
`npm run serve:test` in `server/` and set
`EXPO_PUBLIC_SYNC_URL=http://<your computer's IP>:8799`. Then
`SYNC_TEST_URL=http://127.0.0.1:8799 npx jest own.test` checks the app's
client against it.

### Project layout

```
src/
  app/                 routes only; each file renders a screen from a feature
  features/
    calculator/        keypad, display and pure calculator logic
    vault/             codes, device secret, local keys, locking
    events/            encrypted event log, local stores, projection
    sync/              sync engine, unread indicator, presence
      backend/         one interface, two servers: own server and Supabase
    pairing/           QR invites
    chat/ gallery/ notes/ files/ activity/
    media/             per-file encryption, local blob cache, players and pickers
    notifications/     push subscription for web and Android
    spaces/            create screen, header, tabs, settings
  shared/              crypto, bytes, storage, theme, time, UI kit
server/                small self-hosted sync server (Node, Postgres, files on disk)
supabase/
  migrations/          schema, row level security, storage and push tables
  functions/notify/    sends the calculator-style ping
  tests/               row level security tests
```

## Security model

Everything a partner sees is encrypted on the sender's phone. The server stores
ciphertext, sequence numbers and two anonymous account ids per space.

| Secret | Where it lives | Protection |
|---|---|---|
| Device secret | Android keystore; on web, sealed by a non-extractable WebCrypto key | never leaves the device |
| Code | nowhere | stretched with `scrypt(code, deviceSecret)` |
| Space local key | device storage | sealed under a key derived from the code |
| Content keyring (one key per epoch) | device storage | sealed under the local key |
| Events (messages, notes, …) | device and server | XChaCha20-Poly1305 with the keyring, bound to space and event id |
| Photos, voice, files | device cache and private bucket | own random key per file, carried only inside an encrypted event |

- **Pairing**: the QR code carries the space id, a one-time token and the
  keyring. The server keeps only a hash of the token; an invite works once, for
  ten minutes, and a space never has more than two members.
- **Removing a partner** revokes their server access and switches to a new key
  epoch, so anything added afterwards is unreadable with their old keys.
- **Recovery**: a partner on a new phone is invited again and gets the full
  history back.
- **Locking**: the space locks when the app goes to the background, after five
  minutes without a touch, or when the phone is laid face down. Locking wipes
  the keys from memory. Screenshots are blocked inside spaces on Android.
- **Notifications** never contain content, names or space ids; bursts are
  throttled to one ping per 30 seconds.
- **Access rules**: members only see their own spaces; invites, joins and
  removals go through checked functions. Both servers enforce the same rules
  and are tested for them: `supabase/tests` and `server/test`.

## Deploying

### Backend

The app works with either server. The own server is lighter and runs on a
small VPS: see [docs/server.md](docs/server.md). Its data can later move to
Supabase without anyone noticing: see
[docs/moving-to-supabase.md](docs/moving-to-supabase.md).

For Supabase:

1. Create a Supabase project and link it: `npx supabase link --project-ref <ref>`.
2. In *Authentication › Sign In / Providers*, enable **Anonymous sign-ins**.
3. Push the schema: `npx supabase db push`.
4. Generate web push keys: `npx web-push generate-vapid-keys`.
5. Set the function secrets and deploy:

   ```bash
   npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
   npx supabase functions deploy notify
   ```

6. Put the project URL, the publishable key and the VAPID public key in the
   app's environment (`EXPO_PUBLIC_*`, see `.env.example`).

### Web app

```bash
npm run build:web    # writes dist/
npx wrangler pages deploy --branch main  # publishes dist/ to Cloudflare Pages (wrangler.jsonc)
```

Any static host with HTTPS and a fallback to `index.html` works too. Add the
web app's address to the sync server's `ALLOWED_ORIGINS`.
Push alerts need HTTPS; on iPhone they work once the app is added to the Home
Screen.

### Android APK

```bash
npx eas build --profile preview --platform android
```

The `preview` profile produces an APK for direct install. Push alerts on
Android need a Firebase project: add `google-services.json`, upload the FCM key
to EAS, and set the EAS project id in `app.json`. Without it the app works and
alerts stay hidden in settings.

A local build also works: `npx expo prebuild -p android`, then
`cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`.
Release builds are signed with your own key, set up once as described in
[docs/android-release.md](docs/android-release.md); without it they come out unsigned.
On Windows, native builds hit the 260-character path limit from a deep
folder: enable long paths, or build from a copy at a short path such as `C:\pe`.

## Reporting a security problem

Please don't open a public issue. Report it privately with **Report a
vulnerability** on the repository's **Security** tab, with the
details and steps to reproduce, and give a reasonable time to fix it before
publishing.

## Contributing

Issues and pull requests are welcome. Run the checks in
[Development](#development) before sending a change, and keep comments to the
*why*: the code should explain the *what*.

## License

[AGPL-3.0](LICENSE). You can use, study, change and share it. If you run a
changed version as a service for others, you must publish your changes under
the same license.
