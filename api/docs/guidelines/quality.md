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

## Atlas live evaluation

`AtlasLiveTest` runs Atlas against the real Gemini models; it is skipped unless
`-Datlas.live=true` and costs money per turn, so the gate never runs it. Scenarios and extra trips
are data in `src/test/resources/atlas/`; `AtlasLiveScenariosTest` checks that data in the gate.

```bash
./mvnw -ntp -Dtest=AtlasLiveTest -Datlas.live=true -Datlas.suite=smoke test
```

The build fails whenever a scenario fails; read the `Atlas live scenarios=N failures=M` line.
`-Datlas.scenario=id1,id2` and `-Datlas.repeats=N` narrow or repeat a run.
`-Datlas.mode=deep` runs every turn as "Caprichado"; each `Atlas operation=` log line names the
model and `thinking=` level the call was sent with.

`AtlasBytesTest` and `PlanningSchemaGoldenTest` pin the bytes the model receives (policies,
chat context, read results, corrections, schemas) against `src/test/resources/atlas/golden/`. An
unchanged golden directory is the proof that a change sends the same bytes; after an intended
change, rewrite the files with `-Dgolden.update=true` and review their diff.

What a change to `assistant/` needs, after the gate:

| Change | Live run |
|---|---|
| Atlas code that sends the model the same bytes | `smoke` suite, once |
| Prompt, schema, correction, or tool result text | prove which bytes changed, then the affected scenarios in five independent runs (one Maven invocation each) |
| A new reply block type or block shape | add it to `ReplyBlock` and teach `AtlasLiveChecks` about it (the gate fails until both agree), then `smoke` |
| A fix for a live failure | the failing scenarios in five independent runs first; the whole matrix only afterwards, as a regression check |

- Repeats inside one Maven invocation are not independent samples; count separate invocations.
- Real conversations in the browser, by traveler persona and with pass/fail criteria:
  [atlas-conversations.md](../../../.agents/skills/browser-check/atlas-conversations.md).
- `ATLAS_EVAL` and `ATLAS_REPLY` lines are parsed by the evaluation aggregator; keep their format.
- A `PROVIDER_UNAVAILABLE` from a failed HTTP request is the network, not Atlas: rerun that suite.

## Working conventions

- Keep changes small and focused; never reformat unrelated files.
- Flag every API contract change explicitly.
- `.gitattributes` pins `mvnw` and `*.sh` to LF.
- Commit only when explicitly asked (skill `commit`); never push automatically.
