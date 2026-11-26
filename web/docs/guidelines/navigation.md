# Navigation — Routes, Guards & Layouts (`web/`)

## Source of truth

- Route path constants: `src/shared/routes/routes.ts`
- Router wiring: `src/app/routes/router.tsx`
- Navigation items: `src/features/navigation/model/navigation-items.ts`

Always reference `routes` constants — never hardcode route strings in `<Link>`, `navigate()`, or
navigation configs.

## Path convention

Shape: `/<resource>/[<subresource>/]<action-or-subview>/:id` (kebab-case segments).

- Place action or subview segments (`edit`, `new`, `details`) **before** `:id` so parameter
  segments are always trailing (e.g. `/trips/details/:id`, `/trips/edit/:id`).

## Adding a screen

1. Add the path constant in `shared/routes/routes.ts`.
2. Wire the route in `app/routes/router.tsx` under the guarded layout route so it inherits app
   chrome, scroll handling, and session protection.
3. Lazy-load page bundles through a retry-aware wrapper (plain `React.lazy` fails permanently if
   a deploy replaces a hashed chunk between navigation clicks).
4. If the screen is a top-level destination, add it to `NAVIGATION_ITEMS`. Actions (such as
   "New trip") belong on the relevant screen, not as navigation destinations.

## Guarded and public routes

- **Guarded routes** sit under the authenticated layout route; unauthenticated visitors redirect
  to sign-in with the requested same-origin path sanitized into `next`.
- **Public routes** (landing, sign-in, sign-up, password reset) live outside the guarded layout
  and are registered in the public route list (`shared/session/`) so an expired token never traps
  the user in a redirect loop.

## Responsive navigation and accessibility

- On desktop (`lg` and up), navigation docks cleanly; on mobile, navigation opens inside an
  accessible drawer/dialog with focus trapping, `Escape` dismissal, and automatic close on link
  navigation.
- Every icon-only control carries an accessible `aria-label`.

## Error and unknown routes

- Unknown paths render `NotFoundPage` inside the appropriate layout.
- Route rendering errors hit `RouteErrorElement`; top-level errors hit `AppErrorBoundary`.
