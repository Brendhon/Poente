# Storage — Browser Persistence (`web/`)

## Canonical usage

All browser storage reads and writes go through typed wrappers in `src/shared/storage/`.

- Never call raw `localStorage.*` or `sessionStorage.*` directly in features or components.
- The sole exception is an inline pre-paint theme script in `index.html` (if used), which must
  reference the exact same physical key defined in `shared/storage/keys.ts`.

## Key source of truth

- Define every key once in `src/shared/storage/keys.ts`, namespaced with `poente:`:
  - `localStorageKeys` for persistent cross-tab preferences/state;
  - `sessionStorageKeys` for temporary per-tab flow state.
- Wrap reads/writes safely so restricted-storage environments or corrupted JSON never crash
  rendering.

## Session and preference rules

- Access session keys (`accessToken`, cached user metadata) exclusively through
  `shared/session/`.
- **Selective sign-out cleanup:** sign-out and session expiration remove user-identifying keys by
  name — never call `localStorage.clear()`, which wipes device/browser preferences such as theme
  and language used on public sign-in screens.
- Only persist explicit user preference choices; do not write system defaults into storage (doing
  so prevents the app from following OS theme/locale changes).

## Language preference

- `poente:locale` holds the language the traveler picked explicitly (sign-in or Settings
  selector) or the account language applied after sign-in; read and write it only through
  `shared/i18n/locale-preference.ts`. Sign-out keeps it.

## Security note

Browser storage is readable by JavaScript in the same origin and is not a defense against XSS.
Namespacing improves hygiene and isolation between features, not cryptographic security.
