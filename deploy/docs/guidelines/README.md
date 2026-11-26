# Guidelines — Poente Deploy (`deploy/`)

Production infrastructure conventions for Docker Compose stacks, edge routing, secrets, and
container operations.

## Logging block (mandatory on every service)

Docker's default `json-file` driver grows without bound. Every `docker-compose.yml` defines and
attaches this anchor to **every** service (including Traefik and PostgreSQL):

```yaml
x-logging: &default-logging
  driver: local
  options:
    max-size: 10m
    max-file: "5"

services:
  example:
    restart: unless-stopped
    logging: *default-logging
```

## Networking and exposure

- `deploy/edge/docker-compose.yml` creates the shared external network (`poente_network`).
- App stacks (`deploy/apps/api/`, `deploy/apps/web/`) attach only their HTTP-facing container to
  `poente_network` as `external: true`.
- Stateful backends (PostgreSQL) live on an internal-only network defined inside `apps/api/`.
- Application containers declare `expose:` rather than `ports:`; Traefik terminates TLS on 80/443.

## Environment templates and scripts

- Every stack ships an `environment.example` listing every required variable and noting shared
  contracts (e.g. `CORS_ALLOWED_ORIGINS` matching the web origin, `DB_*` credentials matching
  Postgres).
- When `deploy/scripts/` contains an env generator or bootstrap script, every key addition,
  rename, or removal in `environment.example` updates that script in the **same commit**.
- Production secrets (DB passwords >= 16 chars, JWT/signing keys >= 256 bits) never carry
  development defaults in production templates.

## Container naming and resources

- Containers use explicit `container_name: poente-<role>`.
- Persistent volumes use explicit fixed names (`poente_<role>`) so moving the clone directory never
  orphans data.
- JVM services define `deploy.resources.limits` (`cpus`, `memory`) together with
  `-XX:MaxRAMPercentage=75` -> [../../../docs/guidelines/docker-images.md](../../../docs/guidelines/docker-images.md).

## Verification

- Run `docker compose config -q` for every touched stack using a temporary `.env` copied from
  `environment.example`, then delete the temporary `.env`.
- Run `shellcheck -x` on any modified shell script under `deploy/scripts/`.
