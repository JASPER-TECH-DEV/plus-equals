# Plus Equals — Phase 1

A working calculator. Type a space's code and press **=** to open it.
Hold **=** on a new code (4–12 digits) to create a space.

Phase 1 covers: calculator, local encrypted spaces, codes, decoy-by-convention,
encrypted notes, change code, delete space, auto-lock, screenshot blocking.
Chat, gallery, documents, QR pairing and sync come in Phases 2–3.

## Run it

```bash
npm install
npx expo start          # then open in a development build or Expo Go
npm run web             # browser preview (development only, see below)
npm test                # calculator + vault tests
npm run typecheck
npx expo lint
```

`expo-screen-capture` and `expo-secure-store` need a real device; use a
development build (`npx expo run:android` / `run:ios`, or `eas build --profile development`).

## Security model

| Thing | Where | Form |
|---|---|---|
| Device secret (32 random bytes) | OS keystore (`expo-secure-store`, this device only, when unlocked) | raw |
| Code | nowhere | never stored |
| Lookup tag | SQLite kv | `HMAC(master, "tag")` |
| Space key (32 random bytes) | SQLite kv | XChaCha20-Poly1305 under `HMAC(master, "wrap")` |
| Space name/colour, notes | SQLite kv | XChaCha20-Poly1305 under the space key, AAD binds each item to its space |

`master = scrypt(code, deviceSecret, N=2^14, r=8, p=1)`.
Guessing codes needs the device's keystore secret *and* an scrypt run per guess.
A wrong code shows nothing: the calculator just keeps calculating.

Locking (calculator button, app going to background/inactive) drops the key from memory.

**Web build is a dev preview only**: browsers have no keystore, so the device
secret sits in `localStorage` (`src/lib/store.web.ts`).

## Layout

- `src/app/` — screens (Expo Router): `index` calculator, `create`, `space/*` notes + settings
- `src/lib/calc.ts` — pure calculator logic and code detection
- `src/lib/crypto.ts` — key derivation and sealing
- `src/lib/vault.ts` — spaces and notes on top of `store`
- `src/lib/store.ts` / `store.web.ts` — platform storage
