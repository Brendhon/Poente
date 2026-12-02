# Security — Filter Chain, Public Paths, CORS & Secrets

## Security filter chain

- One `SecurityConfig` in `auth.infrastructure.security`: stateless, CSRF disabled for bearer API
  endpoints, `PublicPaths` open, everything else authenticated.
- An unauthenticated request to a protected path receives a uniform `401` `ApiErrorResponse`
  without revealing which validation step failed (expired, malformed, revoked, or unknown).
- Filter order is explicit: request context resolution runs **before** authentication;
  authentication runs **before** MDC logging so log lines carry the authenticated user ID.
- The authentication filter never returns 403/500 on malformed or expired tokens — it leaves the
  request unauthenticated so the entry point emits the single canonical `401` that `web/`
  interprets as "signed out".

## Authentication strategy (Google Sign-In)

- Users sign in via Google Identity (`POST /auth/google` with a Google ID token).
- `api/` verifies the Google ID token against `GOOGLE_CLIENT_ID`, resolves or creates the minimal
  user record automatically (no manual user registration or user CRUD), and issues a Poente
  session JWT signed with `SESSION_JWT_SECRET`.
- Every protected endpoint derives the owner strictly from `AuthPrincipal`, never from request
  payloads.

## Public paths (single source of truth)

`shared.web.PublicPaths` is the single canonical list of unauthenticated paths. Both
`SecurityConfig` and OpenAPI security customization read from it so runtime enforcement and API
documentation never diverge.

- Only `/actuator/health` is exposed on Actuator, returning status only (`show-details: never`); no `info` or metrics endpoints are enabled.
- OpenAPI (`/swagger-ui.html`, `/v3/api-docs`) is **non-prod only** (disabled under `prod`).

## CORS

- `CORS_ALLOWED_ORIGINS` configures explicit allowed origin patterns with credentials enabled —
  never `*` in production.
- Development provides a local default; **`prod` provides no default** so a deployment missing
  `CORS_ALLOWED_ORIGINS` fails fast at startup.
- Expose any custom response header the frontend must read via `setExposedHeaders`.

## Secrets and credentials

- **Dedicated secret per purpose:** never reuse one secret key across unrelated features.
- **No production defaults:** development values live in default config; `application-prod.yml`
  requires secrets and base URLs via environment variables and fails startup if absent.
- **Discrete environment variables:** split multi-field credentials into individual variables
  rather than raw JSON blobs.
- **Store tokens/codes as digests:** verification codes, reset links, or API tokens are hashed at
  rest and compared by digest — never stored or read back in plaintext.
- **Never log secrets, tokens, passwords, or auth links** in application logs.
- Enforce `@Size` bounds on all public free-text inputs so oversized payloads answer `400`, never
  `500`.
