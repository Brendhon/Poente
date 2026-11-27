# REST API — OpenAPI, Errors & Response Shape

## OpenAPI 3 (springdoc)

Every endpoint is documented with OpenAPI 3 (`/swagger-ui.html`, `/v3/api-docs`), enabled only in
non-`prod` profiles. Because `web/` consumes this API directly, **announce every contract change
explicitly** (routes, DTO fields, status codes, error codes).

Document as you write:

- Controller class: `@Tag(name, description)` — one tag per bounded context.
- Endpoint method: `@Operation(summary)` — one action-oriented line.
- Protected endpoints: bearer security requirement applied consistently from `PublicPaths`
  metadata rather than repeating `401`/`403` annotations manually on every method.
- DTOs: `@Schema(example, description)` on non-obvious fields; bean-validation annotations
  (`@NotBlank`, `@Email`, `@Size`) automatically enrich the spec.

## Error shape (`ApiErrorResponse`)

- Each bounded context maps its own domain exceptions via a package-scoped
  `@RestControllerAdvice(basePackages = ...)` returning `ApiErrorResponse` — avoid a sprawling
  global handler that couples every context's exceptions together.
- `ApiErrorResponse` (`{error, code, message}`, plus optional `details` omitted when null) is
  the only custom error payload — never return ad-hoc `Map<String, Object>` error bodies.
- `web/` branches on HTTP status, `code`, and optional structured `details`; `message` is English
  developer prose and is never parsed or displayed directly to end users.
- Validation (`400`) and framework access refusals (`403`) follow consistent structured responses.

## Paginated listings

- `GET` endpoints accept zero-based `page` and `size` and return `{items, total, page, size}`.
- Clamp `page < 0` to `0` and out-of-range `size` to a bounded default (e.g. 1–200, default 20).
- Every paginated query defines a deterministic tie-breaker ending in `id` so items never shift
  across pages.
- Omit absent optional filters instead of binding nulls ([persistence.md](persistence.md)).

## Batch label resolution

When a listing references IDs of another aggregate, resolve display labels server-side in **one
batched projection query** for the whole page — never N+1 per row. If a referenced ID no longer
exists, return `null` for the label rather than failing the listing.
