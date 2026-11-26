# User Flows — Afora

Core user journeys for the web application (all UI copy in **pt-BR**, no i18n overhead).

## 1. Authentication (Google Sign-In)

- Public sign-in screen with "Entrar com Google" (Google Identity Services / OAuth2).
- `web/` sends the Google ID token to `api/` (`POST /auth/google`).
- `api/` validates the Google token against `GOOGLE_CLIENT_ID`, upserts/resolves the user record
  (no manual user registration or user CRUD screens), and issues an Afora session JWT.
- Guarded routes redirect unauthenticated visitors to sign-in, preserving the intended path as
  `next`.

## 2. Trip Dashboard

- Lists the authenticated user's trips with status filters: **Todas** (`all`), **Ativas**
  (`active`), **Futuras** (`future`), **Passadas** (`past`).
- Quick action to create a new trip.
- Clicking a trip opens its detail workspace.

## 3. Trip Creation & Settings

- Form validated with React Hook Form + Zod (`name`, `country`, `startDate`, `endDate`, optional
  `description`, plus planned traveler/budget metadata).
- Trip settings screen allows editing metadata and deleting a trip behind explicit confirmation.

## 4. Day-Grouped Itinerary & Multi-Step Activity Creation

- Trip detail screen organizes activities grouped by day, ordered by start time, showing daily
  duration and highlighting time overlaps.
- Multi-step activity creation flow:
  1. Choose category (`Acomodação`, `Transporte`, `Alimentação`, `Lazer`, `Outro`) and optional
     place subtype.
  2. Search and pick a place via `api/`'s Places endpoints (autocomplete, text search, or nearby
     recommendations anchored to an existing reference point like the hotel).
  3. Fill dates, start/end times, description/notes (and planned cost/status fields) with
     cross-field validation (`endDate >= startDate`, `endTime > startTime` on same day).
- Activity detail screen displays place info (address, rating, opening hours, website) and allows
  editing or deletion.

## 5. Embedded AI Assistant

- Accessible inside each trip workspace to ask questions, compare alternatives, and build or adjust
  the itinerary through streaming conversation.
- Displays pending write proposals as interactive confirmation cards before committing changes.

## 6. Installable PWA

- Web manifest using `web/public/icon-192.png` and `web/public/icon-512.png`, responsive dark-first
  mobile layout (`390x844` verified with zero horizontal overflow).
