# Architecture — Bounded Contexts & Hexagonal Layers

Enforced by `ArchitectureRulesTest` (ArchUnit) during `./mvnw verify`. Any violation fails the
build.

## Modular monolith

One Spring Boot deployable using the latest stable Java and Spring Boot release (exact versions
live in `api/pom.xml`). Top-level packages under `com.poente.api` split the system into low-coupling
**bounded contexts** plus a `shared` kernel:

| Package | Bounded context |
|---|---|
| `auth` | Google ID token sign-in, session JWT issuance/validation, security filter chain |
| `trips` | Trips, activities, day-grouped itineraries, travelers, costs, options, conditions |
| `places` | Server-side Google Places API v1 integration (autocomplete, details, text/nearby search) |
| `assistant` | Embedded conversational AI planner (streaming chat, tool calling, `AiProvider` port, PostgreSQL chat history) |
| `shared` | Shared kernel (`PublicPaths`, `ApiErrorResponse`, `OpenApiConfig`, `AuthPrincipal`) |

Keep this table in sync with `api/src/main/java/com/poente/api/` as contexts are implemented.

## Layering per bounded context

```text
<context>/
├─ domain/          pure model, value objects, domain exceptions, ports — NO Spring/JPA/web
├─ application/     use cases orchestrating the domain via ports — NO infrastructure imports
└─ infrastructure/
   ├─ persistence/  JPA entities + Spring Data repositories (outbound adapters)
   ├─ security/     security filter chain and adapters (`auth` context only)
   └─ web/          REST controllers, request/response DTOs, context `@RestControllerAdvice`
```

Dependency direction is strictly `infrastructure -> application -> domain`. The domain points
outward only through ports it declares.

## Enforced ArchUnit rules

1. `domain` never depends on `application`, `infrastructure`, Spring, or `jakarta.persistence`.
2. `application` never depends on `infrastructure`.
3. A context integrates with another through that context's `..domain..` (published model and
   ports), never its `infrastructure`; a foreign `application` class only through the allowlist
   described in "Crossing a context boundary".
4. `@RestController` resides only in `..infrastructure.web..`.
5. `@Entity` and Spring Data repositories reside only in `..infrastructure.persistence..`.

**Empty rules must fail (`archRule.failOnEmptyShould=true` in `archunit.properties`).** A rule
cannot silently turn green because a package was renamed or bytecode failed to parse. If a rule
temporarily has no matching class during scaffolding, mark it with `allowEmptyShould(true)` and
remove that call in the same commit that adds the first matching class.

## Crossing a context boundary

Rule 3 is `contextsIntegrateOnlyThroughDomain` in `ArchitectureRulesTest`:

- **`domain`:** allowed across contexts. Its model and ports are the published surface.
- **`application`:** allowed only for a class listed in `ALLOWED_APPLICATION_DEPENDENCIES`, keyed by
  source context, with the reason in the constant's comment. Nested classes match through their
  top-level class.
- **`infrastructure`:** never.

Before adding an `application` entry, depend on a published domain port instead, as `trips` uses
`places.domain.port.PlacesGateway`. Add an entry only when the caller must reuse the use case's own
validation or ownership checks, and state that reason in the comment.
