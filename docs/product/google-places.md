# Google Places Integration — Server-Side Specification (`api/`)

Place search lives in **`api/`** under the `places/` bounded context so `GOOGLE_PLACES_API_KEY`
never reaches the browser and both `web/` and `assistant/` tools share one typed integration.

## Target Google Places API v1 operations

Base URL: `https://places.googleapis.com/v1` (authenticated via `X-Goog-Api-Key` header and
explicit minimal `X-Goog-FieldMask` headers to control billing/free-tier usage).

### Phase 1 (MVP)
1. **Autocomplete (`POST /places:autocomplete`)**
   - Input: `input` (non-empty query), optional `locationBias` circle (`latitude`, `longitude`,
     `radius` 1–50,000m), optional `includedPrimaryTypes`, optional `sessionToken`.
   - Output: place predictions (`placeId`, structured main/secondary text, types).
2. **Place Details (`GET /places/{placeId}`)**
   - Input: `placeId`, optional `sessionToken` (closing an autocomplete session), minimal field mask
     by default.
   - Output: normalized `Place` snapshot (display name, formatted address, coordinates, rating,
     opening hours, price level/range, website, phone, editorial summary, dining/lodging flags).

### Phase 2 (Advanced search & AI assistant tools)
3. **Text Search (`POST /places:searchText`)**
   - Input: `textQuery`, optional `locationBias` circle, optional `includedType`.
   - Output: list of normalized `Place` entries.
4. **Nearby Search (`POST /places:searchNearby`)**
   - Input: `locationRestriction` circle (valid lat `[-90, 90]`, lng `[-180, 180]`, radius
     `1..50000` meters), `includedPrimaryTypes`, `rankPreference` (`DISTANCE` | `POPULARITY`).
   - Output: nearby `Place` suggestions (e.g., restaurants or attractions near the user's hotel).
5. **Place Photos (`GET /{photoName}/media?maxWidthPx=800&skipHttpRedirect=true`)**
   - Photo names come from the `photos` field of Place Details, capped at three per place, and
     each one becomes a short-lived image URL that carries no API key.
   - Served as `GET /places/{placeId}/photos` for the Atlas option cards and the activity detail
     sheet; `web/` loads it only for the card or sheet on screen, since every photo shown is a
     billed media request.
   - Photo names and URLs expire and the provider's terms bar storing them: they live only in the
     details cache, never in `PlaceDetailsResponse`, an activity snapshot, or Atlas history.
   - Every photo is shown with its first `authorAttributions` entry (linked when it has a URI) and
     a "Google Maps" credit.
   - **Phase 6 ([visual discovery](../studies/visual-discovery/study.md)):** the endpoint also
     serves one thumbnail-size photo for itinerary cards and trip covers. Resolved photo URIs stay
     in a short-TTL in-memory cache that is never persisted, and a monthly photo budget guard
     answers with no photos once its configured cap is reached, so `web/` falls back to icons.
     Trip covers use the trip's stored destination place ID.

## Place subtype taxonomy by activity category

- **`accommodation`:** `hotel`, `motel`, `hostel`, `guest_house`, `bed_and_breakfast`
- **`transportation`:** `airport`, `train_station`, `bus_station`, `subway_station`,
  `transit_station`, `ferry_terminal`, `taxi_stand`, `car_rental`, `parking`, `gas_station`
- **`food`:** `restaurant`, `cafe`, `bar`, `bakery`, `meal_takeaway`, `meal_delivery`, `food`,
  `seafood_restaurant`, `steak_house`, `italian_restaurant`, `chinese_restaurant`,
  `japanese_restaurant`, `mexican_restaurant`, `indian_restaurant`, `thai_restaurant`,
  `pizza_restaurant`, `burger_restaurant`, `sushi_restaurant`, `vegetarian_restaurant`,
  `vegan_restaurant`, `fast_food_restaurant`, `ice_cream_shop`, `coffee_shop`, `tea_house`,
  `brewery`, `winery`, `distillery`
- **`leisure`:** `tourist_attraction`, `museum`, `art_gallery`, `amusement_park`, `aquarium`,
  `zoo`, `park`, `national_park`, `historic_site`, `monument`, `statue`, `castle`, `palace`,
  `church`, `temple`, `mosque`, `synagogue`, `library`, `theater`, `cinema`, `stadium`, `arena`,
  `bowling_alley`, `casino`, `race_track`, `golf_course`, `ski_resort`, `water_park`,
  `hiking_trail`, `beach`, `mountain`, `lake`, `river`, `waterfall`, `forest`, `cave`, `volcano`,
  `island`
- **`other`:** `locality`, `neighborhood`, `street_address`, `postal_code`, `country`,
  `point_of_interest`, `establishment`, `landmark`, `shopping_mall`, `grocery_store`, `pharmacy`,
  `bank`, `atm`, `post_office`, `hospital`, `police_station`, `fire_station`

## Guardrails & free-tier protection

- Validate coordinates (`-90..90`, `-180..180`), radius (`1..50000`), and non-empty queries before
  issuing outbound calls.
- Always send an explicit, minimal `X-Goog-FieldMask` header — never request `*`.
- Propagate `sessionToken` across autocomplete typing and the subsequent Place Details selection to
  keep Places billing grouped per session.
- Cache normalized Place Details responses in a lightweight short-TTL in-memory cache (bounded size,
  e.g., 5–15 minutes TTL) in `places/infrastructure/` to avoid redundant lookups during itinerary
  building and AI tool calls.
- Always apply an explicit timeout and map upstream HTTP/timeout errors into `ApiErrorResponse`
  codes (`PLACES_UNAVAILABLE`, `PLACES_TIMEOUT`, `PLACE_NOT_FOUND`).
- Treat `GOOGLE_PLACES_API_KEY` as a server-side secret with no default in `prod`.
