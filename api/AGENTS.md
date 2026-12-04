# AGENTS.md — Poente API (`api/`)

Backend of **Poente** (personal travel planner). Single Spring Boot deployable organized as a
modular monolith of hexagonal bounded contexts backed by PostgreSQL.

## Router

| Question | File |
|---|---|
| Entry point and user-ownership isolation DoD | [docs/CONVENTIONS.md](docs/CONVENTIONS.md) |
| Bounded contexts, hexagonal layers, ArchUnit rules | [docs/guidelines/architecture.md](docs/guidelines/architecture.md) |
| Flyway, `ddl-auto=validate`, PostgreSQL test DB, query traps | [docs/guidelines/persistence.md](docs/guidelines/persistence.md) |
| Security chain, public paths, CORS, secrets | [docs/guidelines/security.md](docs/guidelines/security.md) |
| OpenAPI 3, `ApiErrorResponse`, pagination, response shapes | [docs/guidelines/api.md](docs/guidelines/api.md) |
| Maven gate, test rules, working conventions | [docs/guidelines/quality.md](docs/guidelines/quality.md) |
| Editorial policy and fast question router | [docs/guidelines/README.md](docs/guidelines/README.md) |
| Why an area is designed the way it is | [docs/design-notes/README.md](docs/design-notes/README.md) |
| Multi-stage Docker image & build/push scripts | [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md) |
| Local run and overview (pt-BR) | [README.md](README.md) |

## Invariants

- **`domain` is pure:** dependency direction is `infrastructure -> application -> domain`.
  Contexts integrate through each other's `domain`; a foreign `application` class needs an entry in
  `ALLOWED_APPLICATION_DEPENDENCIES` (`ArchitectureRulesTest`) with its reason, and a foreign
  `infrastructure` class is never allowed -> `architecture.md`.
- **User-owned resources are isolated by authenticated user:** every trip, itinerary, waypoint, or
  personal setting checks ownership against the authenticated principal and ships an isolation
  test -> `CONVENTIONS.md`.
- **Tests run on real PostgreSQL with Flyway enabled** (no H2), against a shared test database:
  every test uses random IDs and unique emails/names, never asserting total table row counts ->
  `persistence.md`, `quality.md`.
- **Never edit a released Flyway migration** (comments included) — always add `V<n+1>` ->
  `persistence.md`.
- **ArchUnit must actually analyze classes:** `archRule.failOnEmptyShould=true`; remove
  `allowEmptyShould(true)` as soon as a matching class exists -> `architecture.md`, `quality.md`.
- **Production secrets have no default:** `application-prod.yml` fails fast when required secrets
  or `CORS_ALLOWED_ORIGINS` are missing -> `security.md`.
- **Flag every API contract change explicitly** — `web/` consumes this API -> `api.md`.
- **Atlas changes need a live run the gate does not do** (`smoke` at least; five independent runs
  for prompt or schema bytes) -> `quality.md`.

## Working here

- **Gate:** `./mvnw -ntp spotless:apply verify` from `api/` against the test PostgreSQL; report
  real output and literal test count -> `quality.md`.
- **Language:** code, comments, docs, and commits in English; `api/README.md` and chat in pt-BR.
- **Commit only when asked** (skill `commit`); never push automatically.

## Conflict resolution order

1. `api/docs/guidelines/*` win inside their subject.
2. `api/docs/CONVENTIONS.md` owns the user-ownership DoD and backend checklist.
3. `api/docs/design-notes/*` explain why; they never override a guideline.
4. This file routes — it never overrides the source code.
