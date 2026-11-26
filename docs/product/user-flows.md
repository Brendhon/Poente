# User Flows — Poente

Core user journeys for the web application (all user-facing UI copy in **pt-BR**, no i18n
overhead).

## 1. Authentication (Google Sign-In) — Phase 1

- Public sign-in screen with "Entrar com Google" (Google Identity Services).
- `web/` reads `googleClientId` alongside `apiBaseUrl` from `/environment.json` at runtime (zero
  build-time secrets) and sends the Google ID token to `api/` (`POST /auth/google`).
- `api/` validates the Google token against `GOOGLE_CLIENT_ID`, upserts/resolves the user record
  (no manual registration or user CRUD screens), and issues a signed Poente session JWT (7-day
  expiry; no refresh token in MVP).
- `web/` stores the JWT and user summary through `shared/session/` (`localStorage`), redirects
  unauthenticated visitors on guarded routes to sign-in preserving the intended path as `next`, and
  clears user-scoped session keys on sign-out or `401`.

## 2. Trip Dashboard — Phase 1

- Lists the authenticated user's trips with status filters: **Todas** (`all`), **Ativas**
  (`active`), **Futuras** (`future`), **Passadas** (`past`).
- Handles all four list states: loading skeleton, error with retry, empty workspace, and empty
  filter match.
- Quick action to create a new trip; clicking a trip opens its detail workspace.

## 3. Trip Creation & Settings — Phase 1 (extended in Phase 3)

- Form validated with React Hook Form + Zod (`name`, `country`, optional `destinations`,
  `startDate`, `endDate`, optional `description`; Phase 3 adds `defaultCurrency` and traveler
  profiles).
- Trip settings screen supports editing metadata and deleting a trip behind explicit confirmation.
- Attempting to narrow trip dates when activities exist outside the new range displays a clear
  validation message stating how many activities must be moved or removed first.

## 4. Day-Grouped Itinerary & Multi-Step Activity Creation — Phase 1 (extended in Phase 2)

- Trip detail screen displays each trip day in order:
  - Top-of-day banner/section for multi-day activities covering that date (notably `accommodation`).
  - All-day / unscheduled section for single-day activities without start/end times.
  - Chronological timed schedule showing daily duration (excluding `accommodation` and untimed
    items) and highlighting time overlaps.
- Multi-step activity creation and edit flow:
  1. Choose category (`Acomodação`, `Transporte`, `Alimentação`, `Lazer`, `Outro`) and optional
     place subtype.
  2. Optionally search and pick a place via `api/`'s Places endpoints (Autocomplete + Details in
     Phase 1; Text Search and Nearby recommendations anchored to an existing trip place such as the
     hotel in Phase 2), or skip to create a manual activity without a Place ID.
  3. Fill `title` (pre-filled when a place was chosen), dates (within trip bounds), optional
     start/end times, and description/notes (Phase 3 adds lifecycle status and cost) with
     cross-field validation (`endDate >= startDate`, `endTime > startTime` on the same day when
     times are set).
- Activity detail view displays place metadata (address, rating, opening hours, website) when
  present and allows editing or deletion.

## 5. Embedded AI Assistant — Phase 2

- Lives inside each trip workspace as a **collapsible side panel (split-pane/drawer) on desktop**
  and a **dedicated tab/sheet on mobile (`390x844`)** so desktop users can inspect the itinerary
  side by side without crowding small screens.
- Resumes the trip's single active conversation from PostgreSQL and provides a "Nova conversa"
  action that archives the current thread and starts fresh.
- Streams assistant replies incrementally in pt-BR (SSE).
- Renders pending write proposals as interactive batch confirmation cards supporting per-item
  approval or bulk "Confirmar todas" / "Recusar", refreshing the itinerary automatically upon
  confirmation and preserving resolved states (`confirmed` / `rejected`) across page reloads.

## 6. Rich Planning & Shareable Summary — Phase 3

- **Travelers:** manage trip traveler profiles (name/label, age group, preferences/mobility notes)
  inside trip settings/workspace.
- **Costs:** view total trip cost and per-person breakdown automatically converted to
  `Trip.defaultCurrency` (falling back to per-currency grouping if the FX provider is unavailable).
- **Decision slots & options:** compare competing quotes (`agency` vs. `direct`) with structured
  conditions (baggage, cancellation, refundability, rescheduling), update status (`idea..booked`),
  and promote a chosen/booked option into an itinerary activity.
- **Shareable summary:** generate a concise pt-BR text/Markdown trip summary ready to copy and send
  to fellow travelers.

## 7. Installable PWA — Phase 1

- Web manifest using `web/public/icon-192.png` and `web/public/icon-512.png`, dark-first responsive
  mobile layout verified at `390x844` with zero horizontal overflow.
- Offline Service Worker caching is explicitly deferred beyond the initial phases.
