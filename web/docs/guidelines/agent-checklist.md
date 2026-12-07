# Agent Checklist — Poente Web (`web/`)

## 1. File placement decision

### `.tsx`

```text
Feature page/screen?          -> src/features/<feature>/pages/
Feature-scoped UI component?  -> src/features/<feature>/ui/
Cross-feature reusable UI?    -> src/shared/ui/<concern>/
Route layout with Outlet?     -> src/layouts/
App providers / composition?  -> src/app/providers/
Standalone page (no feature)? -> src/pages/
Used by only one component?   -> colocate near consumer
```

### `.ts`

```text
Feature React hook / context? -> src/features/<feature>/hooks/
Cross-feature React hook?     -> src/shared/hooks/
Feature React-free logic?     -> src/features/<feature>/model/
Feature API calls?            -> src/features/<feature>/api/
Cross-feature React-free?     -> src/shared/model/
Shared types (no runtime)?    -> src/shared/types/
```

UI copy goes in the typed catalogs of `src/shared/i18n/` (`pt-BR` source, `en` translation) ->
[architecture.md](architecture.md#ui-copy-and-languages).

## 2. Runtime boundary rule

```text
Imports React runtime (hooks, JSX, providers, components)?
-> YES: pages/, ui/, hooks/, layouts/, app/
-> NO:  model/, api/, shared/model/, shared/types/
```

Canonical rules: [architecture.md](architecture.md).

## 3. Split rule

```text
Reused across 3+ call sites or multiple features?
-> YES: promote to src/shared/ui/ or src/shared/model/
-> NO:  keep colocated inside the owning feature
```

## 4. Done gate (before final response)

- Run and report real output from [quality.md](quality.md).
- Confirm zero layer-boundary violations ([architecture.md](architecture.md)).
- Confirm naming and style conventions ([code-conventions.md](code-conventions.md)).
- Verify routes ([navigation.md](navigation.md)), storage ([storage.md](storage.md)), and brand
  tokens ([branding.md](branding.md)) when touched.
