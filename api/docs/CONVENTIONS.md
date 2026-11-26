# Conventions — Poente API (`api/`)

Operational checklist and resource-ownership rules for the Poente backend. Detailed rules live in
[guidelines/README.md](guidelines/README.md).

## Resource ownership DoD (mandatory)

Poente stores personal travel data (trips, itineraries, waypoints, activities, preferences). Every
endpoint and query touching user-owned data has no database-level RLS safety net unless explicitly
added — **ownership isolation is enforced in application code and verified by tests**:

1. **Derive the owner from the authenticated principal**, never from a request body or query param
   supplied by the caller.
2. **Scope every read, update, and delete by `owner_user_id` (or equivalent owner column)** so a
   signed-in user cannot read, modify, or delete another user's records — even when guessing a
   valid UUID.
3. **Return `404 Not Found` (not `403`)** when a user requests a resource ID owned by someone
   else, avoiding resource-existence enumeration unless a domain rule explicitly requires `403`.
4. **Ship an ownership-isolation test** with every new or modified user-owned endpoint: create a
   resource as User A, attempt read/write/delete as User B, and assert rejection.

## Pre-delivery checklist

- [ ] Layer boundaries respected (`infrastructure -> application -> domain`; pure `domain`).
- [ ] Every schema change ships a new `V<n+1>` Flyway migration; no released migration edited.
- [ ] Ownership DoD satisfied and tested for every user-owned endpoint.
- [ ] OpenAPI annotations (`@Tag`, `@Operation`, `@Schema`) added; contract changes announced.
- [ ] `./mvnw -ntp spotless:apply verify` passes on real PostgreSQL with zero `Couldn't import class` warnings.
