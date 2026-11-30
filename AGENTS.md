# Poente — Monorepo Agent Guidelines

Operational entry point for AI sessions in **Poente** (personal travel planner monorepo: React web app, Java API, and production deployment stack). Read this before making changes.

## Router (question -> file)

| Question | File |
|---|---|
| Frontend architecture, UI conventions, branding, storage, gate | [web/AGENTS.md](web/AGENTS.md) |
| Backend architecture, persistence, security, OpenAPI, gate | [api/AGENTS.md](api/AGENTS.md) |
| Production Docker Compose, Traefik edge, logging, env templates | [deploy/AGENTS.md](deploy/AGENTS.md) |
| Docker image build & publish scripts (`web/` and `api/`) | [docs/guidelines/docker-images.md](docs/guidelines/docker-images.md) |
| Product domain model, user flows, Google Places & AI assistant spec | [docs/product/README.md](docs/product/README.md) |
| Monorepo editorial policy for docs and code comments | [docs/guidelines/README.md](docs/guidelines/README.md) |
| Cross-cutting architecture rationale (why it is this way) | [docs/design-notes/README.md](docs/design-notes/README.md) |
| Setup, overview, and running each module | [README.md](README.md) |

## Language policy

| Surface | Language |
|---|---|
| User conversation, plans, explanations, and walkthroughs | **pt-BR** |
| All `README.md` files (`README.md`, `web/`, `api/`, `deploy/`) | **pt-BR** |
| Initial UI copy and user-facing product text | **pt-BR** |
| Code, identifiers, code comments, Javadoc/JSDoc | **English** |
| `AGENTS.md`, `docs/**`, `.agents/**`, studies/proposals | **English** |
| Git commit messages and PR descriptions | **English** |

Never translate a file's language casually. Always speak with the user — including implementation plans and walkthroughs and final reports — in **pt-BR**.

## Commit shape

Conventional Commits in **English** (`feat`, `fix`, `refactor`, `docs`, `test`, `build`, `chore`, `ci`, `style`, `perf`), optional monorepo scope (`web`, `api`, `deploy`, `docs`, `agents`):

- One concern per commit; pick the type the change actually is.
- Imperative subject that stands on its own; body explains *why*, not what the diff shows.
- Local Git hooks (`lefthook.yml`, installed via root `pnpm install`) enforce staged lint/formatting, secret and Flyway immutability guards, Conventional Commits in `commit-msg`, and Docker-free module checks in `pre-push` — never bypass with `--no-verify`.
- Full protocol -> skill `commit`.

## Simplicity budget

- Ship the simplest version that satisfies the requirement. If extra complexity is genuinely required, state why in two sentences before writing it.
- Prefer CSS/flex/grid over JS layout measurement unless flex/grid cannot express it.
- No abstraction with fewer than three call sites, except extracting a cohesive rule so it can be tested without Spring, HTTP, or the database; that reason goes in the two sentences above.
- Docs and comments are written for the agent doing the next task (no state, dates, owners, version numbers outside config files, or copied counts) -> skill `ai-first-writing`.

## Contract-first and done gate

- **Cross-boundary changes (`api/` <-> `web/`)**: read both sides from source with `file:line` evidence before planning -> skill `contract-first`. Flag every API contract change explicitly.
- **Done sequence**: code review -> browser check when UI changed (skill `browser-check`) -> validation gate for every touched module (skill `gate`). Never run a browser check while a heavy gate is running.
- Never report success on a partial gate; always paste real output and literal test counts.
- **Atlas parity**: a feature that reads or changes traveler planning data ships its Atlas read, proposal, and live scenarios in the same task, or the task states why not -> [docs/product/ai-assistant.md](docs/product/ai-assistant.md) (rule "Atlas parity").

## Boundaries and stale state

- **Do not commit, branch, push, or revert unless explicitly asked.** Leave changes in the working tree and list every new untracked file.
- **Clean up finished subagents:** if your client supports spawning subagents and requires explicit cleanup, terminate each subagent as soon as it returns its final result and no further follow-up is needed.
- Re-read any file immediately before editing if it may have changed outside the session. If its content differs from what you last saw, report the change and re-plan.

## Conflict resolution order

1. Module-specific `docs/guidelines/*` win inside their own domain.
2. Root `docs/guidelines/*` win for cross-cutting rules (editorial policy, Docker images).
3. `docs/design-notes/*` explain why; they never override a guideline.
4. `AGENTS.md` files route and summarize invariants; they never override the source code.
