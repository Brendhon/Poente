# Page Override — Atlas (`/assistant` and the trip workspace)

Screen-specific rules extending [../MASTER.md](../MASTER.md) for `features/assistant/`.

- **Two shapes of one chat (`AtlasChat`):**
  - `/assistant` (no trip yet) fills the viewport below the app header with a centered
    `max-w-3xl` reading column. This is a deliberate full-bleed exception to the
    `max-w-7xl px-*` workspace container: the page cancels `main`'s padding with negative margins.
  - Inside a trip, `AtlasTripLayout` is a layout route around `TripWorkspacePage`. The trip page
    never imports `assistant/`; it links to `ROUTES.tripDetails(..., { atlas, focusDate,
    focusActivity })`.
- **Docked panel (`min-width: 1280px`):**
  - The workspace fills the viewport below the app header
    (`fixed inset-x-0 top-[calc(4rem+1px)] bottom-0`) so the page itself never scrolls: only the
    itinerary pane and the Atlas column scroll, each on its own, which avoids a page scroll
    competing with the chat scroll. A centered `max-w-[100rem]` row keeps side gutters
    (`px-6 lg:px-8`, `gap-6`), and Atlas is a full-height rounded card (`w-[26rem]`,
    `2xl:w-[30rem]`), so each confirmed change shows in the itinerary beside the chat.
  - The panel opens through `?atlas=1` and closes back into the regular workspace.
    Transfer scroll position when switching between the window and the itinerary pane.
  - Below `xl`, the itinerary plus a fixed column would squeeze the day agenda, so the panel is
    not docked there.
- **Overlay (below `1280px`):**
  - The same chat opens in a Radix dialog: full screen on mobile, a right `28rem` sheet from `md`.
  - It opens only through `?atlas=1`, so browser Back closes it.
- The floating **Atlas** launcher opens the trip conversation in the workspace and the trip-less
  conversation on the dashboard. Reserve space below the last content while the launcher is visible.
- **Options deck motion:** `.poente-slide-forward` / `.poente-slide-back` (200ms, `opacity` +
  `translateX` only) re-run per card through a `key`; the global reduced-motion rule disables them.
- **One deck for every pick:** Google place options (`OptionsDeck`) and trivago stays
  (`LodgingDeck`) share `ui/SwipeDeck.tsx` (swipe, keep/discard, keyboard, end card), so choosing a
  restaurant and choosing a hotel feel the same. A stay card shows the provider photo, stars,
  rating, amenities and stay total, keeps the trivago credit above the deck, and a previous quote
  renders as a static list.
- **Search Suggestions:** rendered only from a live reply, unmodified, in a sandboxed `srcdoc`
  iframe (`allow-popups allow-popups-to-escape-sandbox`) with a fixed height and
  `colorScheme: 'dark'` on the wrapper plus a `color-scheme: dark` meta in the frame document: the
  provider HTML ships its own `prefers-color-scheme: dark` styles, and matching schemes keep the frame
  transparent instead of painting a white canvas. They are never written to storage.
- **Assistant text** renders Markdown as React elements (`ui/AtlasMarkdown.tsx`: `react-markdown`
  with GFM and single line breaks kept), never as HTML: raw HTML and images are dropped, every
  heading level renders as `h3` under the chat's `h2`, and links open in a new tab. Traveler messages
  sit right on `bg-elevated`; Atlas replies sit unboxed on the left, followed by blocks.
- **Conversation details:** the `⋯` menu opens a dialog over either shape of the chat (`z-40`,
  above the overlay's `z-30`). It shows models by role (planning = classify/plan/search, reply,
  compaction), token totals, the cost labeled as an estimate, and latency per reply. Operations are
  never listed, since they would expose planner stages; failures appear only as plain pt-BR copy per
  category (`model/usage-view.ts`). A failed reply is explained by its last failed call, because a
  failed web search is absorbed and can precede the real cause; a completed reply that absorbed a
  failed step gets a neutral note, never the danger style. Closing returns focus to the `⋯` trigger, because the menu item
  that opened it has unmounted.
