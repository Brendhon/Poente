# Technical Study — Zero-Cost Production Deployment

## 1. Context & restrictions

- **Goal:** put Poente on the internet for the owner plus family and friends at **R$ 0/month**
  (Gemini and Places usage excluded), on a free platform subdomain, accepting cold starts as long
  as the UI tells the user to wait.
- **Restrictions:**
  - The API is Java 25 + Spring Boot + JPA + Flyway (`api/pom.xml`). It needs roughly 400–700 MB
    of RAM and a full vCPU to start in reasonable time, which rules out 0.1 vCPU free instances
    (Koyeb free).
  - Atlas streams replies over long-lived SSE, so the host must allow long requests.
  - The web app is a static SPA that reads `/environment.json` at runtime
    (`deploy/apps/web/environment.json.example`), so any free static host fits.
  - TLS certificates are never a cost: platforms terminate TLS on their subdomains, and Traefik
    already supports Let's Encrypt for self-hosting.
  - Places API v1 requires an active Google Cloud billing account, so one already exists.
  - Ruled out: Fly.io (no free allowance for new organizations), Railway (paid only), Render
    Postgres free (expires 30 days after creation), and paid VPS (outside budget).

## 2. Decision — Hosting topology

| Option | Pros | Cons |
|---|---|---|
| ✅ Cloud Run (API) + Neon (Postgres) + Vercel (web) | Reuses the existing GCP billing account; scales to zero; JVM cold start in the 10–20 s range on 1 vCPU; request timeout up to 3600 s covers SSE; free `*.run.app` and `*.vercel.app` HTTPS; Neon free plan scales to zero after 5 min idle | Card attached to billing, so a runaway bill needs `max-instances` and a budget alert; three dashboards to operate |
| Render free (API) + Neon + Vercel | No card needed; deploys straight from Docker images | Sleeps after 15 min idle and takes about 1 min to wake; free RAM is tight for the JVM |
| Oracle Always Free ARM VM running the current compose | Keeps `deploy/` almost unchanged; always on | Free A1 quota cut to 2 OCPU / 12 GB in 2026; frequent out-of-capacity errors; reports of disabled instances; needs arm64 images and VM upkeep |
| Home PC + Cloudflare Tunnel | No stack change | Machine must stay on; a named tunnel needs a custom domain |

- **Decision (`D01`):** host the API on Cloud Run (`min-instances=0`, `max-instances=1`, request
  timeout 3600 s), the database on Neon free, and the web app on Vercel Hobby. Render is the
  fallback when no card should be involved. `deploy/` compose stays as the self-host/VPS path.
- **Decision (`D02`):** expose only the actuator `health` endpoint, without details. Drop `info`,
  `prometheus`, and `micrometer-registry-prometheus` because nothing scrapes metrics, and drop the
  Traefik router that blocked `/actuator`. `health` doubles as the wake-up ping.
- **Decision (`D03`):** tune the API for scale-to-zero: honor `PORT`, Hikari `minimum-idle: 0`
  with a small pool so Neon can suspend, JVM sized for 512 MiB–1 GiB, and measure startup with the
  Java 25 AOT cache before trying anything heavier.
- **Decision (`D04`):** the web app pings `/actuator/health` on load and, after about 2 s without
  an answer, shows a pt-BR "waking up" state with automatic retry; login and Atlas wait on it
  instead of failing.
- **Reopening trigger:** the GCP bill leaves R$ 0 for a full month, Neon reaches its monthly
  CU-hour or 1 GB storage cap, or cold start exceeds 30 s after D03.

## 3. Impact & target contract

- **`api/`:** actuator exposure reduced to `health` (`api/src/main/resources/application.yml:92-96`,
  `api/pom.xml:65`); Hikari idle settings (`application.yml:13-16`); server port from `PORT`.
  No HTTP contract change for business endpoints.
- **`web/`:** startup health check and waking-up state; `environment.json` generated at deploy time
  from Vercel environment variables.
- **`deploy/`:** Traefik `/actuator` block router removed from `deploy/apps/api/docker-compose.yml`;
  `deploy/README.md` documents the free-cloud path next to the compose path; CI gains an image
  publish and `gcloud run deploy` job via Workload Identity Federation.

## 4. Risks, `UNVERIFIED` & evidence

- **`UNVERIFIED`:** whether the Cloud Run free tier covers `southamerica-east1` or only tier-1
  regions such as `us-central1`; settles region and Brazil latency. Check the live pricing page.
- **`UNVERIFIED`:** with request-based billing, CPU is throttled outside requests; confirm the API
  does no work after the response is sent (for example Atlas auto-compaction).
- **`UNVERIFIED`:** real RAM use and startup time of the API at 512 MiB and 1 GiB.
- **Risk:** Neon suspends idle compute; the first query after idle adds about a second and Hikari
  must tolerate dropped connections.
- **Evidence:**
  - `api/src/main/resources/application.yml:13-16`, `:92-96`; `api/pom.xml:65`;
    `deploy/apps/api/docker-compose.yml` (actuator block labels).
  - Cloud Run pricing and request timeout — https://cloud.google.com/run/pricing,
    https://docs.cloud.google.com/run/docs/configuring/request-timeout (consulted 2026-11-30)
  - Neon free plan limits — https://neon.com/faqs/free-plan-limits-and-quotas (consulted 2026-11-30)
  - Render free tier — https://render.com/docs/free (consulted 2026-11-30)
  - Oracle Always Free resources — https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm
    (consulted 2026-11-30)
  - Fly.io discontinued plans — https://fly.io/docs/about/discontinued-plans/ (consulted 2026-11-30)
  - Koyeb instance types — https://www.koyeb.com/docs/reference/instances (consulted 2026-11-30)
