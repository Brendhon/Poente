---
name: browser-check
description: >-
  Verify UI changes in the running local Poente app through the Chrome DevTools MCP
  (chrome-devtools) — navigate by clicking, inspect console errors, and run performance,
  accessibility, and mobile responsiveness checks on every touched screen. Use whenever a change
  is visible in the UI or when asked to test in the browser, take screenshots, or check
  accessibility, responsiveness, or performance.
---

# Poente — Browser Check (Chrome DevTools MCP)

The browser MCP is `chrome-devtools`. It runs its own isolated Google Chrome instance and profile
without touching the user's personal browser sessions.

## MUST

- **Navigate by clicking.** Use `navigate_page` / `new_page` with a URL only for the origin root
  (e.g. `http://localhost:3000/`) or when no click path exists — and state why in the report.
  Deep URLs trigger a permission prompt via `.agents/hooks/guard-deep-navigation.mjs` because typed
  URLs skip the links, navigation state, and query strings the check is meant to prove.
- **`wait_for` visible text of the destination screen after every navigation click.** A snapshot
  taken immediately after clicking can still reflect the previous screen.
- **Read structure with `take_snapshot`, inspect visuals with `take_screenshot`.** Element `uid`s
  for clicks and form fills come from snapshots; screenshots are for layout verification.
- **Never run while the gate runs** (skill `gate`): heavy builds/tests saturate the machine and
  stall the local app. Run the browser check before the gate, or after it completes.
- **Never type real user credentials.** Always reuse the canonical local test user below (never
  create new random test users) and sign out at the end.
- **Report every scenario you could not verify, with the reason.** Never drop one silently.

## Local test user authentication

Interactive Google OAuth is blocked in automated Chrome instances. When validating authenticated
screens locally, simulate sign-in **without modifying application code** by reusing this fixed
test user in PostgreSQL (`poente-local-postgres`):

- `id`: `00000000-0000-4000-8000-00000000e2e1`
- `google_sub`: `poente-local-test-user`
- `email`: `teste.e2e@poente.local`
- `name`: `Usuário de Teste`
- `picture_url`: `NULL`

Procedure:

1. Ensure the local stack is running (`pnpm dev`, `/actuator/health` -> `200`, Web on `:3000`).
2. Upsert the canonical user via `ON CONFLICT (google_sub) DO UPDATE` into `users` on
   `poente-local-postgres` so the same UUID is always reused.
3. Mint a short-lived HS256 session JWT matching `HmacSessionTokenService` (`iss: "poente-api"`,
   `sub`, `iat`, `exp`, `jti`, `email`, `name`) using `SESSION_JWT_SECRET` from `api/.env` (or the
   local fallback from `api/src/main/resources/application.yml` when unset) and verify
   `GET http://localhost:8080/auth/me` returns `200`.
4. Serve `{ jwt, user }` once from an ephemeral `127.0.0.1:0` HTTP listener with
   `Access-Control-Allow-Origin: *` that exits immediately after the request, and fetch it inside
   `evaluate_script` on `http://localhost:3000/` to set `poente:accessToken` and `poente:user` in
   `localStorage` (avoids `evaluate_script` `sourcePath` workspace restrictions and keeps the JWT
   out of tool arguments, logs, and repo files), then reload `http://localhost:3000/`.
5. Never print or log `SESSION_JWT_SECRET` or the minted JWT, and sign out at the end of the check.

## Per-screen verification pass

Run this sequence for every screen the change touches:

1. **Functional** — exercise the target user flows, reached by clicking from `/`.
2. **Console** — call `list_console_messages` (`types: ["error", "warn"]`) after the flows. Errors
   introduced by the change must be fixed; pre-existing ones are reported separately.
3. **Performance** — reach the screen by clicking, ensure desktop viewport (`resize_page`), then
   run `performance_start_trace` with `reload: true` and `autoStop: true`. Report LCP, CLS, and
   actionable insights (`performance_analyze_insight` on `LCPBreakdown` if LCP regresses). Compare
   Vite dev server metrics against an untouched screen in the same session rather than production
   thresholds.
4. **Accessibility** — run `lighthouse_audit` (`mode: "snapshot"`) on desktop. Report the
   accessibility score and failed audits; fix every failed audit caused by touched code.
5. **Responsiveness (mobile)** — call `emulate` with `viewport: "390x844x3,mobile,touch"`, then
   `take_snapshot` and `take_screenshot`. Verify via `evaluate_script` that
   `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow) and that
   every primary action/menu remains reachable. Run `lighthouse_audit` with `device: "mobile"` to
   verify touch targets and viewport audits. Reset with a bare `emulate` call before the next
   screen.
6. **Degraded conditions** *(only when the change targets loading states or slow networks)* —
   `emulate` with `networkConditions` and `cpuThrottlingRate`, then reset with a bare `emulate`.

## Report format

Provide one table with one row per screen:

| Screen | Functional | Console errors | LCP / CLS | A11y (desktop / mobile) | Mobile layout | Not verified (why) |
|---|---|---|---|---|---|---|

Below the table, list anything the change still needs to fix.

## Traps

- Never leave trace, screencast, or screenshot artifacts in the repository root — omit `filePath`
  or store temporary outputs in the conversation scratch directory.
- `get_network_request` exposes `Authorization` headers in plaintext — never paste them into docs,
  chat summaries, or commits.
- Always call `resize_page` back to desktop dimensions before desktop traces/audits if the window
  was resized; use `emulate` (not window resizing) for mobile checks so DPR and touch are emulated.
- If a page hangs on navigation or HMR, open a `new_page` and continue from `/` by clicking.
