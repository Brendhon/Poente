# Architecture — Poente Web (`web/`)

Single React + TypeScript + Vite + Tailwind CSS application. No module federation or microfrontend
remotes.

## Directory layout

```text
src/
  app/            bootstrap, provider composition, router (composition root)
  layouts/        route layouts (Outlet inside app shell chrome)
  features/<feature>/{pages,ui,hooks,model,api}
  pages/          standalone screens belonging to no single feature (e.g. HomePage, NotFoundPage)
  shared/{ui,hooks,model,providers,routes,environment,api,session,storage,types}
```

UI copy is **pt-BR only** (no i18n framework or locale-switching boilerplate).

## Layer contract (mandatory)

```text
app | layouts -> features | pages -> shared
```

- `app/` and `layouts/` may import from `features/`, `pages/`, and `shared/`.
- `features/*` and `pages/*` may import from `shared/` and from another feature's explicit public
  barrel (`index.ts`).
- `shared/*` never imports from `app/`, `layouts/`, `features/*`, or `pages/*`.
- Nothing imports from `app/`. Contexts and hooks live in `shared/providers` or in the owning
  feature's `hooks/`; `app/` only composes providers.
- `features/*/model` and `shared/model` stay **React-free** (no hooks, no context, no JSX).

## HTTP client and session

- **`shared/api`** owns the single HTTP client configured once at bootstrap from
  `/environment.json` (`apiBaseUrl`). Features define requests in `features/<feature>/api/` over
  this client — never call raw `fetch` or `axios` directly. Streaming responses (SSE) go through
  `shared/api/sse-stream.ts`, the one `fetch` wrapper, because axios cannot stream a response body
  in the browser; it reuses the client's base URL, bearer token and 401 handling. Use `import.meta.env` only for
  build-time flags (`DEV`, `PROD`), never for environment URLs. When adding a new field to
  `/environment.json`, update `shared/environment/runtime-config.ts`,
  `web/public/environment.json.example`, `web/docker/environment.json.example`,
  `deploy/apps/web/environment.json.example`, and `web/README.md` together.
- **Read credentials on every request**, never cached inside a stale client instance, so sign-in
  or sign-out in another tab takes effect immediately. Public auth routes omit the bearer header.
- **A `401` on any protected path ends the session**: clear user-scoped storage keys and redirect
  to sign-in preserving the requested same-origin path as `next`.
- **`shared/session`** owns `AuthProvider` / `useAuth` and user mapping from `/auth/me` in one
  place. Refresh user state by re-fetching `/auth/me` rather than patching cached objects ad hoc.
- **Clear cached queries on account switch or sign-out** so one user never sees another user's
  cached travel data.
- **Error classification:** `api/` responds with `{error, code, message}`. Branch strictly on
  `code` and HTTP status through a shared error reader (`shared/api/error-reader.ts`); map error
  kinds to user-facing copy in `features/*/model/`. Never parse or display backend `message`
  strings to end users.

## Acceptance checks

- Zero `shared/*` imports from `features/*`, `pages/*`, `layouts/*`, or `app/*`.
- Zero imports of `@/app/*` outside `src/app/`.
- Every feature is self-contained under `src/features/<feature>/`.
