---
name: browser-check
description: >-
  Verify UI changes in the running local Poente app through a browser automation MCP (preferentially
  chrome-devtools) — navigate by clicking, inspect console errors, and run performance,
  accessibility, and mobile responsiveness checks on every touched screen. Use whenever a change
  is visible in the UI or when asked to test in the browser, take screenshots, or check
  accessibility, responsiveness, or performance.
---

# Poente — Browser Check

The preferred browser MCP is `chrome-devtools`, which runs its own isolated Google Chrome instance
and profile without touching the user's personal browser sessions. If another browser automation MCP
(e.g. Playwright) is connected instead, map the same checks to its equivalent actions; if no
browser MCP is connected in the current session, report the browser check as unverified with the
reason rather than skipping silently.

## MUST

- **Navigate by clicking.** Open a URL directly (e.g. via `navigate_page` / `new_page`) only for
  the origin root (e.g. `http://localhost:3000/`) or when no click path exists — and state why in
  the report, because typed URLs skip links, navigation state, and query strings the check is meant
  to prove.
- **Wait for visible text of the destination screen after every navigation click** (e.g. via
  `wait_for`). A snapshot taken immediately after clicking can still reflect the previous screen.
- **Read structure via accessibility/DOM snapshots and inspect visuals via screenshots** (e.g.
  `take_snapshot` for element `uid`s used in clicks/fills, and `take_screenshot` for layout
  verification).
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

Run this sequence for every screen the change touches. If the active browser MCP lacks native
support for a step (e.g. performance trace or Lighthouse audit), record that in `Not verified (why)`
rather than omitting it:

1. **Functional** — exercise the target user flows, reached by clicking from `/`.
2. **Console** — inspect browser console errors and warnings after the flows (e.g.
   `list_console_messages` with `types: ["error", "warn"]`). Errors introduced by the change must
   be fixed; pre-existing ones are reported separately.
3. **Performance** — reach the screen by clicking, ensure desktop viewport (e.g. `resize_page`),
   then record a reload performance trace (e.g. `performance_start_trace` with `reload: true` and
   `autoStop: true`). Report LCP, CLS, and actionable insights (e.g. `performance_analyze_insight`
   on `LCPBreakdown` if LCP regresses). Compare Vite dev server metrics against an untouched screen
   in the same session rather than production thresholds.
4. **Accessibility** — run a desktop accessibility audit (e.g. `lighthouse_audit` with
   `mode: "snapshot"`). Report the accessibility score and failed audits; fix every failed audit
   caused by touched code.
5. **Responsiveness (mobile)** — emulate a mobile touch viewport (e.g. `emulate` with
   `viewport: "390x844x3,mobile,touch"`), then capture structure and visual layout (`take_snapshot`
   and `take_screenshot`). Verify in page JS (e.g. `evaluate_script`) that
   `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow) and that
   every primary action/menu remains reachable. Run a mobile accessibility audit (e.g.
   `lighthouse_audit` with `device: "mobile"`) to verify touch targets and viewport audits, then
   reset emulation before the next screen.
6. **Degraded conditions** _(only when the change targets loading states or slow networks)_ —
   emulate throttled network/CPU (e.g. `emulate` with `networkConditions` and `cpuThrottlingRate`),
   then reset emulation.

## Atlas conversations

When a change touches Atlas (prompts, SSE stream, chat UI, proposals), also run the live scripts
and acceptance criteria in [atlas-conversations.md](atlas-conversations.md).

## Report format

Provide one table with one row per screen:

| Screen | Functional | Console errors | LCP / CLS | A11y (desktop / mobile) | Mobile layout | Not verified (why) |
| ------ | ---------- | -------------- | --------- | ----------------------- | ------------- | ------------------ |

Below the table, list anything the change still needs to fix.

## Traps

- Never leave trace, screencast, or screenshot artifacts in the repository root — omit `filePath`
  or store temporary outputs in a temporary directory outside the repository (e.g. `/tmp` or your
  client's scratch directory).
- Network inspection tools (e.g. `get_network_request`) expose `Authorization` headers in plaintext —
  never paste them into docs, chat summaries, or commits.
- Always resize back to desktop dimensions (e.g. `resize_page`) before desktop traces/audits if the
  window was resized; use device emulation (e.g. `emulate`), not window resizing, for mobile checks
  so DPR and touch are emulated.
- If a page hangs on navigation or HMR, open a fresh tab/page (e.g. `new_page`) and continue from
  `/` by clicking.
