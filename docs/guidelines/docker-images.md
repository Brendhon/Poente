# Docker Images — Build, Tagging & Publishing

Canonical container image standard shared by `api/` and `web/`.

## Core principles

- **Self-contained multi-stage builds:** both `api/` (Maven + JDK) and `web/` (Node + pnpm +
  Nginx) compile inside the Docker build stage so only the Docker daemon is required to build a
  release image.
- **Environment configuration:**
  - `api/` builds a single environment-agnostic image; runtime URLs and secrets are injected via
    environment variables at deploy time.
  - `web/` builds a per-environment image because `VITE_APP_URL`, `VITE_API_BASE_URL`, and
    `VITE_GOOGLE_CLIENT_ID` (all public) are baked into the Vite bundle and static HTML metadata at
    build time and validated with Zod before emitting `dist/`.
- **Pinned tags in production:** Cloud Run revisions reference explicit version tags, never
  floating `:latest` tags without deliberate version control.

## Standardized build & push scripts

Each buildable module (`api/docker/scripts/` and `web/docker/scripts/`) provides shell scripts
that resolve paths from their own location (runnable from any working directory):

- **`build.sh [tag] [--no-cache]`** — builds the local image (`poente-api:<tag>` or
  `poente-web:<tag>`). For `web/`, requires `VITE_APP_URL`, `VITE_API_BASE_URL`, and
  `VITE_GOOGLE_CLIENT_ID` in the environment and passes them as `--build-arg`. When no tag is
  passed, reads the project version automatically:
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
  so the dependency layer stays cached; set `HUSKY=0` during container install. Declare
  `ARG VITE_APP_URL`, `ARG VITE_API_BASE_URL`, and `ARG VITE_GOOGLE_CLIENT_ID` before
  `RUN pnpm build` so missing or invalid values fail the image build immediately.
- **Runtime stage:** `nginx:alpine` serving `dist/` on port `80`, exposing `/health` for the
  container healthcheck.
- **Healthcheck loopback:** probe `http://127.0.0.1/health`, never `localhost` (busybox `wget`
  in Alpine resolves `localhost` to `::1`, where Nginx may not listen).

## `api/` image rules

- **Build stage:** compiles the fat JAR with `./mvnw` inside the builder stage and extracts it; runtime stage uses a minimal JRE image with a non-root user and trains a Java 25 AOT cache (`/app/app.aot`) offline during build to accelerate cold starts.
- **Container memory discipline:** Cloud Run (`poente-api`) sets explicit CPU and memory limits
  on the JVM service, paired with `JAVA_OPTS` containing `-XX:MaxRAMPercentage=75` so the heap
  scales to the container ceiling rather than the host RAM.
- **Healthcheck:** probe `http://127.0.0.1:${PORT:-${SERVER_PORT:-8080}}/actuator/health`.
