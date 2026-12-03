# Technical Study — Web Link Previews, Brand Icons & Sharing UX

## 1. Context & restrictions

- **Goal:** make Poente links render crisp, high-contrast rich cards in WhatsApp and other chat/social messengers, fix dark-mode and PWA launcher icon clipping/fading, and streamline mobile sharing and shared-itinerary navigation.
- **Restrictions:**
  - Crawlers (WhatsApp/Meta, Telegram, iMessage, X) do not execute client-side JavaScript, reject relative `og:image` paths, ignore SVG Open Graph images, and drop `og:image` payloads over `600 KB` (recommended `< 300 KB`, ideal `1200×630` PNG/JPEG).
  - Public itinerary links keep the secret access token exclusively in the URL fragment (`/itinerary#<token>`) so the token never reaches Nginx/Cloud Run access logs or `Referer` headers; therefore `/itinerary` static metadata cannot leak per-trip details to crawlers and must stay `noindex, nofollow`.
  - Android PWA adaptive launchers wrap transparent-corner icons inside a forced white circle unless the manifest supplies a dedicated `purpose: "maskable"` icon with an opaque full-bleed background and artwork inside the `80%` centered safe-zone circle; iOS `apple-touch-icon` likewise avoids halos only when opaque full-bleed (`180×180`).
  - Keeping `D05` from [the deploy strategy study](../deploy-strategy/study.md): `poente-web` bakes public environment config at build time with zero secrets.

## 2. Decisions

### Public origin injection (`D01`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Build-time `VITE_APP_URL` via Zod + Vite plugin | Consistent with `D05`; zero runtime string substitution on every Nginx HTML response; invalid/missing URL fails build immediately | Requires `VITE_APP_URL` in CI/CD Variables and makes the Docker image environment-specific (already true per `D05`) |
| Runtime Nginx `sub_filter` from request `Host` / `X-Forwarded-Proto` | No extra CI variable | Depends on proxy header forwarding behind Cloud Run/reverse proxies; breaks `D05` build-time validation |
| Hybrid (build-time with runtime fallback) | Tolerates missing build env | Masks misconfigured builds and adds Nginx complexity for no single-deployment gain |

- **Decision (`D01`):** validate `VITE_APP_URL` as an HTTP(S) URL in [runtime-config.ts](../../../web/src/shared/environment/runtime-config.ts) and inject it into static HTML metadata via a Vite plugin using [html-meta.ts](../../../web/src/shared/environment/html-meta.ts).
- **Reopening trigger:** Poente needs a single `poente-web` container image served simultaneously across multiple public hostnames without per-environment builds.

### Crawler-specific static `/itinerary` HTML (`D02`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Post-build `itinerary.html` emitted in Vite `generateBundle` + Nginx `location ~ ^/itinerary/?$` | Zero JS crawler receives `Roteiro compartilhado · Poente` preview, `og-itinerary.png`, and both `<meta name="robots">` and HTTP `X-Robots-Tag: noindex, nofollow`; reuses exact hashed JS/CSS bundle | Requires keeping Nginx route matching aligned with `ROUTES.sharedItinerary` |
| Single `index.html` fallback for all routes | Zero extra Nginx block | WhatsApp shows generic app copy for shared itineraries and crawlers miss static `noindex` headers |
| Server-side HTML endpoint in `api/` | Could embed per-trip names | Breaks `poente-web` static hosting boundary and requires moving token out of `#fragment` (log leak risk) |

- **Decision (`D02`):** emit `itinerary.html` alongside `index.html` during `vite build` ([vite.config.ts](../../../web/vite.config.ts)) and serve it from Nginx ([nginx.conf](../../../web/docker/nginx.conf)) with `X-Robots-Tag: noindex, nofollow` and repeated security headers (Nginx drops `server`-level `add_header` inheritance whenever a `location` defines `add_header`). Intentionally keep `Allow: /` without `Disallow: /itinerary` in [robots.txt](../../../web/public/robots.txt) so social preview crawlers can fetch `og-itinerary.png` and search engines can see the `noindex, nofollow` directives rather than ignoring them behind a crawl block.
- **Reopening trigger:** public sharing moves to explicit opt-in public slugs where per-trip dynamic OG tags justify SSR/edge rendering.

### Brand mark contrast & asset suite (`D03`)

- **Decision (`D03`):** refine contrast, luminance, rim visibility, and small-size stroke clarity in [logo.svg](../../../web/public/logo.svg), regenerate standard rounded icons + multi-resolution `favicon.ico`, add opaque full-bleed `apple-touch-icon.png` (`180×180`) and `icon-maskable-{192,512}.png` (artwork inside the `80%` safe zone), and ship `1200×630` opaque RGB PNG cards (`og-image.png`, `og-itinerary.png`) under `150 KB` alongside [robots.txt](../../../web/public/robots.txt).

### Sharing & mobile navigation ergonomics (`D04`)

- **Decision (`D04`):** enrich native share / clipboard messages with trip title and formatted dates via [trip-share-message.ts](../../../web/src/features/trips/model/trip-share-message.ts), gate `SharedItineraryPage` queries on `useApiReadiness()` so Cloud Run cold starts never flash premature error states, add guest forwarding, live caption, and smooth day-jump scrolling on shared itineraries, add one-tap `webcal://` + native share on `TripCalendarPage`, promote `Compartilhar` to the top action bar of `TripWorkspacePage`, and render single-string `<title>` elements across all routed pages.

## 3. Impact & target contract

- **`api/`:** None. No endpoint, schema, or header change.
- **`web/`:** `VITE_APP_URL` added to `runtime-config.ts`, `vite-env.d.ts`, `.env.example`, `docker/Dockerfile`, `docker/scripts/build.sh`, `docker/docker-compose.yml`, and `docker/nginx.conf`; new `web/public/` icons, OG cards, `manifest.webmanifest`, and `robots.txt`; sharing and `<title>` improvements across feature pages.
- **CI/CD & docs:** `.github/workflows/ci-cd.yml` passes `VITE_APP_URL`; guidelines, `deploy.md`, `user-flows.md`, and `web/README.md` updated in place.

## 4. Risks, `UNVERIFIED` & evidence

- **`UNVERIFIED`:** Live link-preview rendering in WhatsApp (Android/iOS) and launcher icon installation on Android/iOS devices must be verified against the deployed HTTPS origin after `VITE_APP_URL` is built and published on `main`.
- **Risk:** If `VITE_APP_URL` is omitted or misconfigured in GitHub Actions Variables, `deploy-web` fails fast at `vite build` (intentional safeguard against shipping broken previews).
- **Risk:** Editing `<meta>` or `<link rel="canonical">` attribute structure in `web/index.html` without updating `html-meta.ts` causes `vite build` to fail loudly via `replaceRequired`.
- **Evidence:**
  - `web/index.html`, `web/vite.config.ts`, `web/src/shared/environment/runtime-config.ts`, `web/src/shared/environment/html-meta.ts`, `web/docker/nginx.conf`, `web/public/manifest.webmanifest`
  - `web/src/features/trips/pages/TripSharingPage.tsx`, `web/src/features/trips/pages/SharedItineraryPage.tsx`, `web/src/features/trips/ui/SharedItineraryDocument.tsx`, `web/src/features/trips/pages/TripCalendarPage.tsx`, `web/src/features/trips/pages/TripWorkspacePage.tsx`
  - Meta / Open Graph & WhatsApp link preview constraints (1200×630, ≥ 300px wide, < 600 KB PNG/JPEG, absolute HTTPS URLs, first 300 KB of HTML) — https://developers.facebook.com/docs/sharing/webmasters/ (consulted 2026-12-03)
  - Web App Manifest maskable icons (80% centered safe zone) & Apple touch icon guidelines — https://web.dev/articles/maskable-icon and https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html (consulted 2026-12-03)
