# Docker Images — Build, Tagging & Publishing

Canonical container image standard shared by `api/`, `web/`, and `deploy/`.

## Core principles

- **Self-contained multi-stage builds:** both `api/` (Maven + JDK) and `web/` (Node + pnpm +
  Nginx) compile inside the Docker build stage so only the Docker daemon is required to build a
  release image.
- **One image per environment:** never bake environment-specific URLs or secrets into an image.
  Runtime configuration is mounted or injected via environment variables at deploy time.
- **Pinned tags in production:** `deploy/` references explicit version tags, never floating
  `:latest` tags without deliberate version control.

## Standardized build & push scripts

Each buildable module (`api/docker/scripts/` and `web/docker/scripts/`) provides shell scripts
that resolve paths from their own location (runnable from any working directory):

- **`build.sh [tag] [--no-cache]`** — builds the local image (`poente-api:<tag>` or
  `poente-web:<tag>`). When no tag is passed, reads the project version automatically:
  - `api/`: from `api/pom.xml`, anchored on the module's own `<artifactId>` so the parent Spring
    Boot version is never read by mistake.
  - `web/`: from `web/package.json` (`"version"`).
- **`push.sh <namespace> [tag]`** — validates the local image exists, tags
  `<namespace>/<image>:<tag>`, and pushes.
- **Non-interactive authentication only:** if both `DOCKER_USERNAME` and `DOCKER_TOKEN` are set,
  authenticate via `docker login --password-stdin`; otherwise reuse an existing `docker login`
  session; otherwise fail with a clear error message. Never prompt interactively.

## `web/` image rules

- **Build stage:** copy manifest files (`package.json`, `pnpm-lock.yaml`, `.npmrc`) before source
  so the dependency layer stays cached; set `HUSKY=0` during container install.
- **Runtime stage:** `nginx:alpine` serving `dist/` on port `80`, exposing `/health` for the
  container healthcheck.
- **Strip dev runtime config:** delete `/usr/share/nginx/html/environment.json` in the
  `Dockerfile` so a production deployment that forgets to mount its own fails loudly instead of
  pointing at `localhost`.
- **Healthcheck loopback:** probe `http://127.0.0.1/health`, never `localhost` (busybox `wget`
  in Alpine resolves `localhost` to `::1`, where Nginx may not listen).

## `api/` image rules

- **Build stage:** compiles the fat JAR with `./mvnw` inside the builder stage and extracts it; runtime stage uses a minimal JRE image with a non-root user and trains a Java 25 AOT cache (`/app/app.aot`) offline during build to accelerate cold starts.
- **Container memory discipline:** `deploy/` sets explicit CPU and memory limits on every JVM
  service, paired with `JAVA_OPTS` containing `-XX:MaxRAMPercentage=75` so the heap scales to the
  container ceiling rather than the host RAM.
- **Healthcheck:** probe `http://127.0.0.1:${PORT:-${SERVER_PORT:-8080}}/actuator/health`.
