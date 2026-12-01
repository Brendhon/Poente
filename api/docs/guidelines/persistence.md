# Persistence — Schema, Migrations & Queries

## Flyway owns the schema

- Migrations live in `api/src/main/resources/db/migration/`, named `V<n>__<description>.sql`
  sequentially. `V1__baseline.sql` holds the consolidated initial schema created before the first
  production deploy.
- **Never edit a released migration**, including its comments — always add `V<n+1>`. From `V1`
  onward, every migration is immutable: editing or removing a released file changes its checksum and
  breaks startup validation.
- `.lefthook/pre-commit-guards.mjs` blocks commits that modify or delete `V*.sql` files by default.
  `ALLOW_FLYWAY_MIGRATION_EDIT=1` exists strictly as an explicit pre-production escape hatch (so
  other pre-commit hooks still run without `--no-verify`) and must never be used on a migration
  already applied to production.
- Hibernate runs with `ddl-auto=validate` (never `update` or `create-drop`).

## Tests run on real PostgreSQL (no H2)

Integration tests run against a real PostgreSQL instance with Flyway enabled
(`application-test.yml`). Any mismatch between a JPA entity and its migration fails at Spring
context startup.

Do not add H2 to make tests "faster": PostgreSQL-specific SQL (`ON CONFLICT`, JSONB, typed
nullable parameters, advisory locks) behaves differently on H2 and hides real production bugs.

## Context table ownership

Each bounded context owns its tables. Never query or join another context's tables directly as an
integration shortcut — communicate through a published domain port
([architecture.md](architecture.md)).

## Nullable timestamp parameters

Patterns such as `(:param is null or column >= :param)` with a nullable timestamp fail on
PostgreSQL (`could not determine data type of parameter`). Omit optional filters dynamically or
bind a non-null sentinel instead.

## `in (...)` parameter padding

Enable `hibernate.query.in_clause_parameter_padding: true` globally in `application.yml`.
Variable-size `IN` clauses multiply distinct SQL strings and cached prepared statements in both
Hibernate and pgjdbc; padding rounds bind counts to powers of two. PostgreSQL caps bind
parameters at 65,535 (and padding at most doubles the count) — chunk large lists at the caller
rather than disabling padding.
