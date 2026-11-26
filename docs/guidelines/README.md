# Guidelines — Poente Monorepo

Cross-cutting engineering rules that apply across `web/`, `api/`, and `deploy/`. Module-specific
guidelines live inside each module's own `docs/guidelines/` folder.

## Files

| File | Subject |
|---|---|
| [docker-images.md](./docker-images.md) | Multi-stage Dockerfiles, image tagging, build/push scripts, runtime config, and JVM/Nginx container rules |

## Module guidelines

- **Frontend (`web/`):** [../../web/docs/guidelines/README.md](../../web/docs/guidelines/README.md)
- **Backend (`api/`):** [../../api/docs/guidelines/README.md](../../api/docs/guidelines/README.md)
- **Deployment (`deploy/`):** [../../deploy/docs/guidelines/README.md](../../deploy/docs/guidelines/README.md)

## Editorial policy (docs and code comments)

Applies across every module in this repository (full protocol in skill `ai-first-writing`):

1. **Organize by invariant, never by delivery history.** When direction changes, rewrite the
   affected section in place rather than appending updates.
2. **Every line must serve the next task and survive the next feature.** Never write transient
   state, dates, owners, library versions outside config files, or counts copied from code.
3. **One fact, one file.** A guideline owns the rule; a design note explains *why*; `AGENTS.md`
   only routes. Link to the canonical owner instead of duplicating text.
4. **Prefer an automated check over a paragraph.** If a build, linter, or ArchUnit rule can
   enforce an invariant, state the invariant in one line and name the test.
5. **Code comments document traps only** — the ordering constraint, library quirk, or non-obvious
   *why* in 1–3 tense-free English lines. Never narrate code or edit released Flyway migrations.
