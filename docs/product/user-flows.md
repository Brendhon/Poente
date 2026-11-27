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

## 2. User Profile & First-Access Onboarding — Phase 2

- On first login after Google Sign-In (when neither `onboardingCompletedAt` nor
  `onboardingSkippedAt` is set), `web/` presents a quick 2–3 step onboarding flow collecting
  `birthDate`, accessibility/mobility level (+ optional note), travel interests/style chips, and
  preferred pace (`relaxed` | `balanced` | `intense`).
- Includes a prominent **"Pular por agora"** action so visitors are never blocked from reaching the
  dashboard.
- A Profile settings screen accessible from the App Shell lets users review or update these
  preferences at any time.

## 3. Trip Dashboard — Phase 1 (extended in Phase 2)

- Lists the authenticated user's trips with status filters: **Todas** (`all`), **Ativas**
  (`active`), **Futuras** (`future`), **Passadas** (`past`).
- Handles all four list states: loading skeleton, error with retry, empty workspace, and empty
  filter match.
- Quick actions to create a trip manually or launch **"Planejar viagem com o Atlas"** directly into
  the spacious Atlas workspace; clicking a trip opens its detail workspace.

## 4. Trip Creation & Settings — Phase 1 (extended in Phases 2–3)

- Form validated with React Hook Form + Zod (`name`, `country`, optional `destinations`,
  `startDate`, `endDate`, optional `description`; Phase 2 adds an optional collapsible
  **"Perfil da viagem"** section with `travelerCount`, `groupComposition`, `budgetTier`, `pace`,
  `tripInterests`, and `groupConstraints`; Phase 3 adds `defaultCurrency` and individual traveler
  profiles).
- Trip settings screen supports editing metadata/profile and deleting a trip behind explicit
  confirmation.
- Attempting to narrow trip dates when activities exist outside the new range displays a clear
  validation message stating how many activities must be moved or removed first.

## 5. Day-Grouped Itinerary & Multi-Step Activity Creation — Phase 1 (extended in Phase 2)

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

## 6. Atlas — AI Travel Assistant — Phase 2

- Dedicated spacious **Atlas** workspace accessible both from the **Trip Dashboard**
  (**"Planejar viagem com o Atlas"**, starting with no `tripId`) and from **inside a trip
  workspace** (dedicated tab or expanded mode alongside the itinerary; responsive on mobile
  `390x844` with zero horizontal overflow).
- When a trip-less conversation confirms a trip-creation proposal, `api/` creates the trip
  (including any collected Trip Profile), links the conversation's `tripId` automatically, and
  `web/` transitions into that trip's workspace preserving the conversation thread.
- Acts as an interrogative travel specialist grounded in the user's `UserProfile`, `Trip`
  metadata/`TripProfile`, and current activities so it only asks for missing information.
- Streams assistant replies incrementally in pt-BR (SSE) and renders 3 standardized interactive
  blocks alongside concise text:
  1. **Interactive question (`question`):** clickable quick-reply chips (single or multi-select) plus
     free-text fallback.
  2. **Animated options deck (`options`):** presents suggested tours, restaurants, or stays
     (enriched with Google Places metadata) **one option at a time with simple transitions**,
     allowing the user to select or skip each option before feeding selections back into the
     conversation.
  3. **Write confirmation card (`proposal`):** interactive card (single action or batch) for
     creating/updating a trip or adding/editing/deleting itinerary activities, supporting per-item
     approval, **"Confirmar todas"**, or **"Recusar"**, refreshing the trip/itinerary immediately
     and preserving resolved states (`confirmed` / `rejected`) across reloads.
- Context & token controls: displays a subtle divider when auto-compaction has summarized older
  turns, plus manual **"Compactar conversa"** and **"Nova conversa"** actions.

## 7. Rich Planning & Shareable Summary — Phase 3

- **Travelers:** manage individual trip traveler profiles (name/label, age group,
  preferences/mobility notes) inside trip settings/workspace.
- **Costs:** view total trip cost and per-person breakdown automatically converted to
  `Trip.defaultCurrency` (falling back to per-currency grouping if the FX provider is unavailable).
- **Decision slots & options:** compare competing quotes (`agency` vs. `direct`) with structured
  conditions (baggage, cancellation, refundability, rescheduling), update status (`idea..booked`),
  and promote a chosen/booked option into an itinerary activity.
- **Shareable summary:** generate a concise pt-BR text/Markdown trip summary ready to copy and send
  to fellow travelers.

## 8. Installable PWA — Phase 1

- Web manifest using `web/public/icon-192.png` and `web/public/icon-512.png`, dark-first responsive
  mobile layout verified at `390x844` with zero horizontal overflow.
- Offline Service Worker caching is explicitly deferred beyond the initial phases.
