# Architecture — Bounded Contexts & Hexagonal Layers

Enforced by `ArchitectureRulesTest` (ArchUnit) during `./mvnw verify`. Any violation fails the
build.

## Modular monolith

One Spring Boot deployable using the latest stable Java and Spring Boot release (exact versions
live in `api/pom.xml`). Top-level packages under the application root package split the system
into low-coupling **bounded contexts** plus a `shared` kernel (e.g., `auth`, `users`, `trips`,
`itineraries`, `places`, `preferences`, `shared`).

Keep a bounded-context table here once contexts are created in source — an agent treats this list
as the architecture map.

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
3. A context integrates with another **only** through that context's `..domain..` (published model
   and ports), never its `application` or `infrastructure`.
4. `@RestController` resides only in `..infrastructure.web..`.
5. `@Entity` and Spring Data repositories reside only in `..infrastructure.persistence..`.

**Empty rules must fail (`archRule.failOnEmptyShould=true` in `archunit.properties`).** A rule
cannot silently turn green because a package was renamed or bytecode failed to parse. If a rule
temporarily has no matching class during scaffolding, mark it with `allowEmptyShould(true)` and
remove that call in the same commit that adds the first matching class.

## Crossing a context boundary

Every cross-context domain dependency is **explicitly whitelisted** in `ArchitectureRulesTest` so
coupling is always a deliberate, reviewed decision. Prefer inverting dependencies via a port in
`shared` before adding a new cross-context whitelist entry.
