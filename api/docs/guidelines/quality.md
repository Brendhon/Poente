# Quality — Backend Validation Gate & Tests

## The gate

Run natively on the local JDK 25 from `api/` with the test PostgreSQL instance reachable (use
Docker only for `postgres-test`, not for running Maven):

```bash
docker compose -f docker/docker-compose.yml up -d postgres-test
./mvnw -ntp spotless:apply verify      # Windows PowerShell: .\mvnw.cmd -ntp spotless:apply verify
```

Runs compile + Spotless check + JUnit 5 tests + ArchUnit.

- **Use `clean verify`** after adding, renaming, or deleting any Flyway migration, and on the
  first local run (`verify` preserves `target/classes`, which can leave removed migrations on the
  classpath).
- Point tests exclusively at a dedicated test database (`TEST_DB_HOST` / `TEST_DB_PORT` /
  `TEST_DB_NAME` / `TEST_DB_USER` / `TEST_DB_PASSWORD`), never at the local development database.
- Always run `spotless:apply` before finishing and **report the real command output and literal
  test count**. Never claim done on a partial gate.

## ArchUnit bytecode check

Ensure the ArchUnit version in `api/pom.xml` supports the project's active JDK bytecode major
version (check build output for zero occurrences of `Couldn't import class`). An incompatible
ArchUnit version silently skips classes while reporting green unless `failOnEmptyShould=true`
catches it.

## Writing tests

- Use `@SpringBootTest` + `@ActiveProfiles("test")` on real PostgreSQL with Flyway active.
- **Shared test database hygiene:** generate unique random IDs, emails, and names per test
  (`UUID.randomUUID()`), and never assert total row counts on shared tables.
- Assert security refusals on raw response bodies when checking that sensitive fields are absent
  (not merely `null`).
- Never read hashed secrets or tokens back from the database in tests; capture outbound codes or
  links at the port adapter.
- Every user-owned endpoint ships an ownership-isolation test ([../CONVENTIONS.md](../CONVENTIONS.md)).

## Working conventions

- Keep changes small and focused; never reformat unrelated files.
- Flag every API contract change explicitly.
- `.gitattributes` pins `mvnw` and `*.sh` to LF.
- Commit only when explicitly asked (skill `commit`); never push automatically.
