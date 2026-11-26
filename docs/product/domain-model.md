# Domain Model — Afora

Personal travel planner domain concepts and planned extensions. Exact database schemas live in
`api/src/main/resources/db/migration/` as contexts are implemented.

## 1. Core entities

### Trip
- `id`: UUID
- `ownerUserId`: authenticated user identifier (strict resource-ownership isolation)
- `name`: required, 3–100 characters
- `description`: optional, 10–1000 characters when provided
- `country`: country identifier/code + display name
- `startDate`, `endDate`: ISO local dates (`endDate >= startDate`)
- **Derived status** (computed from current date vs. `[startDate, endDate]`):
  - `past`: ended before today
  - `active`: today falls within `[startDate, endDate]`
  - `future`: starts after today
- **Dashboard filter values:** `all`, `past`, `active`, `future`

### Activity
- `id`: UUID
- `tripId`: owning trip UUID
- `type`: one of 5 top-level categories (`ActivityType`):
  - `accommodation` (Acomodação — hotels, hostels, inns, resorts)
  - `transportation` (Transporte — flights, airports, trains, car rentals, parking)
  - `food` (Alimentação — restaurants, cafes, bakeries, markets)
  - `leisure` (Lazer — attractions, museums, parks, trails, beaches, entertainment)
  - `other` (Outro — shopping, pharmacy, banking, health, general services)
- `subType`: fine-grained `PlaceSearchType` (see [google-places.md](./google-places.md))
- `place`: selected place snapshot (external place ID, display name, formatted address,
  latitude/longitude, rating, opening hours, price level, contact/website metadata)
- `startDate`, `endDate`: ISO local dates (`endDate >= startDate`)
- `startTime`, `endTime`: local times (`endTime > startTime` when `startDate == endDate`)
- `description` / `notes`: optional free text

### Itinerary rules (pure domain logic)
- **Day grouping:** activities grouped by their date key (`startDate`).
- **Chronological sorting:** within each day, sorted ascending by start timestamp.
- **Daily duration:** sum of `(end - start)` durations across a day's activities.
- **Time conflict detection:** adjacent sorted activities overlap when `current.end > next.start`.

## 2. Planned extensions for full planning & AI assistant

The domain is designed to grow beyond basic trips and activities with first-class planning data:

- **Travelers:** headcount and traveler profile notes (e.g., age groups, pace, mobility
  preferences) to support per-person cost math and tailored recommendations.
- **Costs:** item amount, currency code, total trip cost, and per-person breakdown.
- **Comparison options:** multiple candidate alternatives for the same decision slot (flights,
  hotels, tour packages) before committing, tracking source (agency vs. direct purchase).
- **Conditions:** fare rules, baggage allowances, cancellation windows, refundability, and
  rescheduling terms.
- **Item lifecycle status:** `idea` -> `quoted` -> `chosen` -> `booked`.
- **Assistant history:** conversations and messages persisted per trip in PostgreSQL
  ([ai-assistant.md](./ai-assistant.md)).
