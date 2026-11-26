# Guidelines — Poente Web (`web/`)

## Start here (execution order)

1. [agent-checklist.md](agent-checklist.md) — placement decision tree + delivery checklist
2. [architecture.md](architecture.md) — folder boundaries, import direction, HTTP & session
3. [code-conventions.md](code-conventions.md) — TypeScript, naming, comments, styling
4. [quality.md](quality.md) — validation gate and test expectations

## Fast routing by question

- Where should this file live? -> [agent-checklist.md](agent-checklist.md)
- Is this import direction valid? How do HTTP and auth session work? -> [architecture.md](architecture.md)
- Naming, TypeScript style, or comment rules? -> [code-conventions.md](code-conventions.md)
- Building a component, form, unsaved-changes guard, or list state? -> [ui-patterns.md](ui-patterns.md)
- Semantic tokens, shared UI kit (`shared/ui/`), layout rhythm, or a11y rules? -> [../design-system/MASTER.md](../design-system/MASTER.md)
- Brand colors, typography, icons, or logo assets? -> [branding.md](branding.md)
- Adding a route, screen, navigation item, or error boundary? -> [navigation.md](navigation.md)
- Reading or writing browser storage? -> [storage.md](storage.md)
- Which checks must pass before finishing? -> [quality.md](quality.md)
- Building or pushing the Nginx Docker image? -> [../../../docs/guidelines/docker-images.md](../../../docs/guidelines/docker-images.md)
- Why is an area designed this way? -> [../design-notes/README.md](../design-notes/README.md)

## Editorial policy

Follows [../../../docs/guidelines/README.md](../../../docs/guidelines/README.md): never duplicate
rules across guides, organize by invariant, rewrite in place when direction changes, and keep code
comments to 1–3 English lines documenting traps only.
