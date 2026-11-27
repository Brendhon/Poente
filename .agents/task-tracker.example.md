# External Task Tracker Configuration (Example)

Poente's execution backlog and roadmap can be managed in an external Notion database via the Notion MCP server, keeping personal workspace URLs and IDs out of version control.

## Setup

1. Copy this file to `.agents/task-tracker.local.md` (ignored by `.gitignore`).
2. Replace the placeholders below with your Notion database details.
3. Ensure the Notion MCP server is connected in your agent client.

```markdown
- **Provider:** Notion MCP
- **Database title:** <NOTION_DATABASE_TITLE>
- **Database URL:** <NOTION_DATABASE_URL>
- **Database ID:** <NOTION_DATABASE_ID>
- **Data Source URL:** <NOTION_DATA_SOURCE_URL>
- **Card language:** pt-BR (technical identifiers in backticks)
```

> When `.agents/task-tracker.local.md` is absent (for example, in a fresh clone) or the Notion MCP server is not connected in the current session, `ship-task` runs normally using free-form requirements provided in chat.

## Expected Notion Schema

| Property | Type | Values / Notes |
|---|---|---|
| `Código` | `text` | Stable task code (`AF-##`, `ICE-##`) |
| `Nome da tarefa` | `title` | Concise task title |
| `Status` | `status` | `Não iniciado` (`to_do`), `Em andamento` (`in_progress`), `Concluído` (`complete`) |
| `Fase` | `select` | `Fase 1 — MVP`, `Fase 2 — IA & Places`, `Fase 3 — Planejamento Rico`, `Icebox` |
| `Escopo` | `multi_select` | `api`, `web`, `deploy` |
| `Tipo` | `select` | `Funcionalidade`, `Bug`, `Melhoria` |
| `Ordem` | `number` | Execution order integer |
| `Descrição` | `text` | 1–2 line task goal |
| `Depende de` | `relation` | Two-way self-relation to prerequisite tasks |
| `Desbloqueia` | `relation` | Synced reverse relation |

## Page Body Convention

- Optional `<callout icon="⚠️" color="yellow_bg">` at the top for `UNVERIFIED` items that must be resolved before coding.
- `## Critérios de aceite` section with interactive `- [ ]` / `- [x]` checkboxes.
