# AGENTS.md — Poente Deploy (`deploy/`)

Production deployment definitions (Docker Compose, Traefik edge, environment templates, and ops
scripts). Contains no application source code.

## Router

| Question | File |
|---|---|
| Deployment guidelines, logging block, security invariants | [docs/guidelines/README.md](docs/guidelines/README.md) |
| Image build/push scripts, runtime `environment.json`, JVM limits | [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md) |
| Startup order and overview (pt-BR) | [README.md](README.md) |
| Monorepo rules, language, commits | [../AGENTS.md](../AGENTS.md) |

## Invariants

- **Every service in every compose declares `x-logging`** (`driver: local`, `max-size: 10m`,
  `max-file: "5"`) so container logs cannot exhaust disk space.
- **Use `expose:`, never `ports:`**, for application and database services; only Traefik in
  `edge/` publishes `80/tcp` and `443/tcp`.
- **PostgreSQL stays on an internal network** scoped to `apps/api/` — never attached to the public
  edge network.
- **Fixed names:** prefix containers with `poente-` and name persistent volumes explicitly
  (`poente_<role>`) so they do not depend on the host directory name.
- **Never commit secrets or live env files** (`.env`, TLS certs/keys, live `environment.json`).
  Version `environment.example` templates and update any config generator script in the same
  commit whenever keys are added, renamed, or removed.
- **Explicit JVM limits:** `apps/api/` sets CPU/memory limits alongside `-XX:MaxRAMPercentage=75`.
- **Pinned image tags** in production compose files; avoid floating `:latest` tags.

## Working here

- **Minimum validation:** `docker compose config -q` in every touched compose directory (with a
  temporary `.env` from `environment.example`), plus `shellcheck -x` on modified `.sh` scripts.
- **Line endings:** `.gitattributes` pins `*.sh` to LF.
- **Language:** docs, comments, and commits in English; `deploy/README.md` in pt-BR.
- **Commit only when asked** (skill `commit`); never push automatically.
