<h1 align="center">Afora</h1>

<p align="center">
  <strong>Planejador de viagens pessoal, estruturado em monorepo com front-end React, API em Java e pilha de implantação Docker.</strong>
</p>

---

## Sobre o Projeto

O **Afora** centraliza o planejamento de viagens, roteiros, pontos de interesse e organização de atividades em uma arquitetura modular dentro de um único repositório.

---

## Estrutura do Monorepo

```text
Afora/
├── web/          # Aplicação front-end em React + TypeScript + Vite
├── api/          # API back-end em Java + Spring Boot (monolito modular hexagonal)
├── deploy/       # Pilha de produção (Docker Compose, Traefik e scripts)
├── docs/         # Guidelines transversais, imagens Docker e notas de design
├── .agents/      # Skills e hooks de automação para agentes
├── AGENTS.md     # Regras operacionais do monorepo
└── README.md
```

| Módulo | Descrição | Documentação | Regras do Agente |
| :--- | :--- | :--- | :--- |
| `web/` | Interface web em React | [web/README.md](./web/README.md) | [web/AGENTS.md](./web/AGENTS.md) |
| `api/` | API REST em Java | [api/README.md](./api/README.md) | [api/AGENTS.md](./api/AGENTS.md) |
| `deploy/` | Implantação em produção (Docker Compose + Traefik) | [deploy/README.md](./deploy/README.md) | [deploy/AGENTS.md](./deploy/AGENTS.md) |
| `docs/` | Política editorial, imagens Docker e notas de design | [docs/guidelines/README.md](./docs/guidelines/README.md) | [AGENTS.md](./AGENTS.md) |

---

## Diretrizes de Engenharia

- **Política editorial e padrões transversais:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Geração e publicação de imagens Docker:** [docs/guidelines/docker-images.md](./docs/guidelines/docker-images.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)

---

## Autor

**Brendhon Moreira**

[LinkedIn](https://www.linkedin.com/in/brendhon-moreira) | [GitHub](https://github.com/Brendhon)
