# Technical Study — Zero-Cost Production Deployment

## 1. Context & restrictions

- **Goal:** put Poente on the internet for the owner plus family and friends at **R$ 0/month**
  (Gemini and Places usage excluded), on a free platform subdomain, accepting cold starts as long
  as the UI tells the user to wait.
- **Restrictions:**
  - The API is Java 25 + Spring Boot + JPA + Flyway (`api/pom.xml`). It needs roughly 400–700 MB
    of RAM and a full vCPU to start in reasonable time, which rules out 0.1 vCPU free instances
    (Render free and Koyeb free are both 0.1 CPU / 512 MB).
  - Atlas streams replies over long-lived SSE, so the host must allow long requests.
  - The web app is a static SPA served by the Nginx image in `web/docker/`.
  - TLS certificates are never a cost: platforms terminate TLS on their subdomains, and Traefik
    supports Let's Encrypt for self-hosting.
  - Places API v1 requires an active Google Cloud billing account, so one already exists.
  - Ruled out: Fly.io (no free allowance for new organizations), Railway (paid only), Render
    Postgres free (expires 30 days after creation), Supabase free (projects pause after about a
    week idle), and paid VPS (outside budget).

## 2. Decision — Hosting topology

| Option | Pros | Cons |
|---|---|---|
| ✅ Cloud Run (API and web) + Neon (Postgres) | Reuses the existing GCP billing account; scales to zero; JVM gets 1 vCPU and startup CPU boost; request timeout up to 3600 s covers SSE; free `*.run.app` HTTPS; web reuses the existing Nginx image; two platforms in total; Neon free scales to zero after 5 min idle | Card attached to billing, so a runaway bill needs `max-instances` and a budget alert; South America egress is billed (cents at this volume); web adds about 1 s on the first open after idle |
| Cloud Run (API) + Neon + Vercel (web) | Web always warm on a CDN, guaranteed $0 | Third platform; duplicates the Nginx headers, SPA fallback and cache rules in another format; Hobby is non-commercial and pauses the project when a quota is exceeded |
| Render free (API) + Neon | No card needed | 0.1 CPU / 512 MB: slow JVM startup and slow requests while awake; sleeps after 15 min idle |
| Oracle Always Free ARM VM running the current compose | Keeps `deploy/` almost unchanged; always on | Free A1 quota cut to 2 OCPU / 12 GB in 2026; frequent out-of-capacity errors; reports of disabled instances; needs arm64 images and VM upkeep |

- **Decision (`D01`):** run the API and the web app as two Cloud Run services in
  `southamerica-east1` (`min-instances=0`, `max-instances=1`; API request timeout 3600 s) and the
  database on Neon free in AWS São Paulo. São Paulo is a Tier 2 Cloud Run region, so the free tier
  (a spending discount at Tier 1 prices) covers roughly 35 h of 1 vCPU request time per month
  instead of 50 h, which is still far above family usage. API and database stay in the same city
  because every query pays the round trip. `deploy/` compose stays as the self-host/VPS path.
- **Decision (`D02`):** expose only the actuator `health` endpoint, without details. Drop `info`,
  `prometheus`, and `micrometer-registry-prometheus` because nothing scrapes metrics, and drop the
  Traefik router that blocked `/actuator`. `health` doubles as the wake-up ping.
- **Decision (`D03`):** tune the API for scale-to-zero: honor `PORT`, Hikari `minimum-idle: 0`
  with a small pool so Neon can suspend, JVM sized for 512 MiB–1 GiB, and measure startup with the
  Java 25 AOT cache before trying anything heavier. Use Neon's direct (non-pooled) endpoint because
  Hikari already pools.
- **Decision (`D04`):** the web app pings `/actuator/health` on load and, after about 2 s without
  an answer, shows a pt-BR "waking up" state with automatic retry; login and Atlas wait on it
  instead of failing.
- **Decision (`D05`):** the web app reads `VITE_API_BASE_URL` and `VITE_GOOGLE_CLIENT_ID` at build
  time, validated so a missing value fails the build, and `/environment.json` is removed. Only one
  environment is published, both values are public, and the runtime file cost a blocking request
  on every open plus several synced templates. The web image therefore becomes per-environment.
- **Decision (`D06`):** squash Flyway migrations into a single `V1` baseline before the first
  production database exists; from the first deploy on, released migrations are immutable.
- **Reopening trigger:** the GCP bill leaves R$ 0 for a full month, Neon reaches its monthly
  CU-hour or 1 GB storage cap, cold start exceeds 30 s after D03, or a second deployed environment
  is needed (reopens D05).

## 3. Impact & target contract

- **`api/`:** actuator exposure reduced to `health` (`api/src/main/resources/application.yml:92-96`,
  `api/pom.xml:65`); Hikari idle settings (`application.yml:13-16`); server port from `PORT`;
  migrations squashed into one baseline. No HTTP contract change for business endpoints.
- **`web/`:** startup health check and waking-up state; configuration from `VITE_*` build
  variables instead of `/environment.json` (`web/src/shared/environment/runtime-config.ts`,
  `web/src/main.tsx`); Nginx listens on the port Cloud Run sends traffic to.
- **`deploy/`:** Traefik `/actuator` block router removed from `deploy/apps/api/docker-compose.yml`;
  web compose builds with build args instead of mounting `environment.json`; `deploy/README.md`
  documents the free-cloud path next to the compose path; CI publishes both images and runs
  `gcloud run deploy` via Workload Identity Federation.
- **Docs:** `docs/guidelines/docker-images.md` (web image is per-environment) and
  `web/docs/guidelines/architecture.md` (environment URLs come from `VITE_*`) change with D05;
  `api/docs/guidelines/persistence.md` records D06.

## 4. Risks, `UNVERIFIED` & evidence

- **Verified (AF-34):** an Atlas turn that continues on the server after client disconnect completes
  under Cloud Run request-based billing when the web polls every 2 s
  (`web/src/features/assistant/hooks/useAtlasConversation.ts:39-41`).
- **Verified (AF-32, AF-34, AF-35):** with the Java 25 AOT cache on 1 vCPU, API RAM stayed at
  320.7 MiB (512 MiB limit) and 295.9 MiB (1 GiB limit). On Cloud Run `southamerica-east1` (1 vCPU,
  1 GiB, startup CPU boost), API cold start takes 6.98–7.33 s Spring init (11.17–11.98 s total
  process startup against Neon); `poente-web` (Nginx, 512 MiB) responds in < 1 s (5.6 ms once
  running), putting cold first open of both services at ~12–13 s (well below the 30 s reopening
  trigger).
- **Risk:** Neon suspends idle compute; the first query after idle adds about a second and Hikari
  must tolerate dropped connections. Neon free sends no usage emails, so storage and compute
  limits surface only as API errors.
- **Risk:** Neon free keeps at most 6 h of restore history; take a manual `pg_dump` before any
  deploy that carries a migration.
- **Evidence:**
  - `api/src/main/resources/application.yml:13-16`, `:92-96`; `api/pom.xml:65`;
    `deploy/apps/api/docker-compose.yml` (actuator block labels); `web/docker/nginx.conf`
    (SPA fallback, one-year cache on `/assets/`).
  - Cloud Run pricing, free tier and regional tiers — https://cloud.google.com/run/pricing,
    https://docs.cloud.google.com/run/docs/locations (consulted 2026-11-30)
  - Cloud Run request timeout — https://docs.cloud.google.com/run/docs/configuring/request-timeout
    (consulted 2026-11-30)
  - Neon free plan limits — https://neon.com/faqs/free-plan-limits-and-quotas (consulted 2026-11-30)
  - Render compute plans — https://render.com/docs/compute-plans (consulted 2026-11-30)
  - Vercel Hobby plan — https://vercel.com/docs/plans/hobby (consulted 2026-11-30)
  - Google Cloud egress pricing — https://cloud.google.com/vpc/pricing-announce (consulted 2026-11-30)
  - Oracle Always Free resources — https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm
    (consulted 2026-11-30)
  - Fly.io discontinued plans — https://fly.io/docs/about/discontinued-plans/ (consulted 2026-11-30)
