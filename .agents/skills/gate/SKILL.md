---
name: gate
description: >-
  Run the validation gate for every Poente module touched by a change (web/, api/, deploy/) and
  report the real output and literal test counts before declaring work done. Use when finishing
  any code, config, schema, or compose change, or when asked to validate or verify the repo.
---

# Poente — Validation Gate

Run this **before** telling the user a task is done. Scope it to every module touched (`web/`,
`api/`, `deploy/`) — targeted runs while iterating, broad runs before finishing.

## MUST

- Run the gate for **every module touched**, not just the primary one.
- **Paste the real command output** (tail is fine). Never paraphrase output you did not see.
- Report **literal test counts** and pass/fail explicitly.
- If any step fails, fix and re-run in the owning session. **Never report success on a partial
  gate** — state what ran, what failed, and what was skipped.
- If a module is not scaffolded yet (no `package.json`, no `pom.xml`, no `docker-compose.yml`),
  state plainly that no build/test runner exists yet instead of claiming a pass.
- **Never drive a browser automation MCP (e.g. `chrome-devtools`) while a heavy gate is running.** Heavy builds
  and tests saturate the machine and stall the local app. Finish the browser check first, then run
  the gate.

## Depth follows the change

- **Docs / copy-only** (markdown, locale strings, comments): run formatting/link checks relevant
  to the touched files. State in the report that this was the light gate and why.
- **Code, types, API, DB migrations, Docker, or config**: run the full module gate below.

## Commands per module

### `web/` — React + TypeScript + Vite (from `web/`)

```bash
pnpm gate   # type-check, lint, format:check, test, build — stops at first failure
```

Targeted iteration commands: `pnpm type-check`, `pnpm lint`, `pnpm format:check`, `pnpm test`,
`pnpm build`.

- Always report the exact Vitest test count. A green run with zero tests must be reported as `0`
  tests, never as "tests passed".

### `api/` — Java + Spring Boot + Maven (from `api/`)

```bash
./mvnw -ntp spotless:apply verify
```

- Runs compile + Spotless check + JUnit tests + ArchUnit against a real PostgreSQL test database
  (never H2).
- **Use `clean verify` after adding, renaming, or deleting any Flyway migration**, and on the
  first local run (`verify` keeps `target/classes`, leaving deleted migrations on the classpath).
- **Verify ArchUnit actually analyzed classes**: check output for `Couldn't import class`. Zero
  occurrences means bytecode was analyzed; any occurrence above zero is a finding (version
  incompatibility with the active JDK).
- If the gate starts a throwaway/test Postgres container, stop and remove it cleanly when done
  without touching the app's development database.
- If Docker is down and required by tests, report it and ask before attempting workarounds.
- **A change under `assistant/` is not done on a green gate alone:** run the Atlas live
  evaluation the change requires ([api/docs/guidelines/quality.md](../../../api/docs/guidelines/quality.md),
  "Atlas live evaluation") and report its `Atlas live scenarios=N failures=M` line.

### `deploy/` and Docker scripts

- For any touched `docker-compose.yml`: validate with `docker compose config -q` using a temporary
  `.env` copied from `environment.example` (never leave untracked `.env` files behind).
- For any touched `.sh` script (`deploy/scripts/`, `web/docker/scripts/`, `api/docker/scripts/`):
  validate with `shellcheck -x` when available, or report if `shellcheck` is unavailable.

## Running long gates in a subagent

When broad Maven/Vite output would clutter a long conversation and your client supports subagents,
you may delegate the final broad run to a lighter/faster subagent with explicit instructions: **run
the gate and report only the module table, literal test counts, and raw failing output — never edit
files**. Clean up the subagent as soon as it reports back (if required by your client); fixing and
re-running stay in the main session.

## Reporting format

Finish with a per-module table:

| Module | type-check / compile | lint / format | tests | arch / config | build |
|---|---|---|---|---|---|
| `web/` | ✅ / skipped | ✅ / skipped | ✅ N | — | ✅ / skipped |
| `api/` | ✅ / skipped | ✅ / skipped | ✅ N | ✅ ArchUnit | ✅ / skipped |
| `deploy/` | — | ✅ shellcheck | — | ✅ compose config | — |

Follow with raw output for any failure and an explicit list of new untracked files.

## MUST NOT

- Declare done with an unrun or failing required step.
- Report "tests passed" when 0 tests ran or no runner exists.
- Commit, branch, or push as part of the gate.
- Reformat unrelated files to make formatting checks pass.
