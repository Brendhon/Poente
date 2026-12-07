# Google Places Integration — Server-Side Specification (`api/`)

Place search lives in **`api/`** under the `places/` bounded context so `GOOGLE_PLACES_API_KEY`
never reaches the browser and both `web/` and `assistant/` tools share one typed integration.

## Target Google Places API v1 operations

Base URL: `https://places.googleapis.com/v1` (authenticated via `X-Goog-Api-Key` header and
explicit minimal `X-Goog-FieldMask` headers to control billing/free-tier usage).
Every operation sends the account language as `languageCode`
([language rules](./localization.md#google-places)).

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
5. **Place Photos (`GET /{photoName}/media?maxWidthPx={400|800}&skipHttpRedirect=true`)**
   - Photo names come from the `photos` field of Place Details, capped at three per place, and
     each one becomes a short-lived image URL that carries no API key. `photos` is an IDs-only
     field, so it does not raise the Place Details SKU; each media request is a billed Place
     Photos event.
   - Served as `GET /places/{placeId}/photos?size=thumbnail|gallery&limit=1..3`: `thumbnail` is
     about 400 px wide, `gallery` (the default) is 800 px, and without parameters the response is
     the gallery size with up to three photos. The Atlas option cards and the activity detail sheet
     use the defaults; `web/` loads it only for the card or sheet on screen.
   - Photo names and URLs expire and the provider's terms bar storing them (only place IDs and,
     for 30 days, coordinates may be cached). Names live only in the details cache; resolved URLs
     and their author credits live only in an in-memory cache (`app.places.photo-cache-ttl`, below
     the URL validity the image response advertises in `Cache-Control`), keyed by place, width,
     and limit, including a list cut short by a failing photo, so it is not billed again. A cache
     hit makes no Google request. Neither ever reaches the database,
     `PlaceDetailsResponse`, an activity snapshot, or Atlas history, and the API never proxies image
     bytes.
   - A monthly budget guard (`app.places.photo-monthly-budget`, below the free tier) counts each
     media request in `place_photo_usage` (calendar month in UTC, numbers only) before it is sent,
     failed ones included, so the count never under-reports. Once the cap is reached the endpoint answers without error, with the photos resolved so
     far and `budgetExhausted: true`, and logs one warning per month; `web/` then shows "Fotos
     indisponíveis até o próximo mês" instead of the carousel.
   - Every photo is shown with its first `authorAttributions` entry (linked when it has a URI) and
     a "Google Maps" credit.
   - **Phase 6 ([visual discovery](../studies/visual-discovery/study.md)):** trip covers use
     `size=thumbnail&limit=1` with the trip's stored destination place ID.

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
