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
  shared/{ui,hooks,model,providers,routes,environment,api,session,storage,i18n,types}
```

## UI copy and languages

The interface speaks `pt-BR` and `en`; product rules and glossary live in
[localization.md](../../../docs/product/localization.md).

- `shared/i18n/` owns the single `i18next` instance, the supported locales, and the language
  selector. It is imported by features and composed by `app/` (`LocaleSync`).
- Catalogs are typed TypeScript modules (`as const`), one namespace per area, in
  `shared/i18n/catalogs/<locale>/<namespace>.ts`. `pt-BR` is the source and the type source, so an
  unknown key or a wrong `{{placeholder}}` fails `tsc`; JSON would widen strings and lose
  placeholder typing. `en` must satisfy `CatalogShape` of its `pt-BR` twin, and
  `catalog-parity.test.ts` checks keys, placeholders, plural forms, and empty strings.
- Ship every user-facing change in both languages in the same PR. Add text, titles, accessible
  names, hints, placeholders, and feedback to the typed catalogs. Preserve traveler-provided text,
  proper names, and language-neutral data.
- Register a new namespace in `shared/i18n/resources.ts` for both languages.
- React-free `model/` code returns catalog keys (with interpolation values) or receives `t`; it
  never imports React hooks.
- Language names in the selector are written in their own language and are not catalog entries.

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

- **`shared/api`** owns the single HTTP client configured once at startup from
  `shared/environment/runtime-config.ts` (`getRuntimeConfig().apiBaseUrl`). Features define requests
  in `features/<feature>/api/` over this client — never call raw `fetch` or `axios` directly.
  Streaming responses (SSE) go through `shared/api/sse-stream.ts`, the one `fetch` wrapper, because
  axios cannot stream a response body in the browser; it reuses the client's base URL, bearer token
  and 401 handling.
- **Build-time environment configuration (`VITE_*`):** `VITE_APP_URL`, `VITE_API_BASE_URL`, and
  `VITE_GOOGLE_CLIENT_ID` (all public) are read from `import.meta.env`, validated with Zod by
  `parseRuntimeConfig` during `vite build` / dev startup (missing or invalid values fail the build),
  and read anywhere in app code solely via `getRuntimeConfig()`. Never read `import.meta.env.VITE_*`
  directly outside `shared/environment/runtime-config.ts`, and never put secrets in `VITE_*`
  variables. `VITE_APP_URL` is also injected into static Open Graph/canonical metadata and used to
  emit `dist/itinerary.html` via `shared/environment/html-meta.ts`. When adding a new `VITE_*`
  variable, update `shared/environment/runtime-config.ts`, `src/vite-env.d.ts`, `web/.env.example`,
  `web/docker/Dockerfile`, `web/docker/scripts/build.sh`, `web/docker/docker-compose.yml`,
  `.github/workflows/ci-cd.yml`, and `web/README.md` together.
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
