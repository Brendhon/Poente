# Guidelines — Poente API (`api/`)

Canonical backend engineering rules. Entry point: [../CONVENTIONS.md](../CONVENTIONS.md).

## Files

| File | Subject |
|---|---|
| [architecture.md](architecture.md) | Modular monolith, bounded contexts, hexagonal layers, ArchUnit |
| [persistence.md](persistence.md) | Flyway migrations, `ddl-auto=validate`, real Postgres tests, query traps |
| [security.md](security.md) | Security filter chain, `PublicPaths`, CORS, secrets, token hashing |
| [api.md](api.md) | OpenAPI 3, `ApiErrorResponse`, pagination, response shapes |
| [quality.md](quality.md) | Maven gate, Spotless, ArchUnit checks, test hygiene |

## Fast routing by question

- Where does a class live? May context A import context B? -> [architecture.md](architecture.md)
- Writing a query or endpoint for user-owned data -> [../CONVENTIONS.md](../CONVENTIONS.md)
- Adding a table, column, migration, or timestamp filter -> [persistence.md](persistence.md)
- Guarding a route, exposing a public path, or adding a secret -> [security.md](security.md)
- Naming an endpoint, mapping an error, or paginating a list -> [api.md](api.md)
- Running the merge gate or writing integration tests -> [quality.md](quality.md)
- Building or pushing the backend Docker image -> [../../../docs/guidelines/docker-images.md](../../../docs/guidelines/docker-images.md)
- Why is an area designed this way? -> [../design-notes/README.md](../design-notes/README.md)

## Editorial policy

Follows the monorepo policy in [../../../docs/guidelines/README.md](../../../docs/guidelines/README.md):
organize by invariant, keep one fact per file, rewrite in place when direction changes, prefer
ArchUnit/tests over prose, and keep code comments to 1–3 English lines documenting traps only.
