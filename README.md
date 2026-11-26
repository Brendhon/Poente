<h1 align="center">Poente</h1>

<p align="center">
  <strong>Planejador de viagens pessoal com assistente de IA embutido, estruturado em monorepo com front-end React, API em Java e pilha de produção Docker.</strong>
</p>

---

## Sobre o Projeto

O **Poente** centraliza o planejamento de viagens, roteiros dia a dia, busca de lugares, custos e um assistente conversacional de IA dentro de um único repositório modular.

---

## Estrutura do Monorepo

```text
Poente/
├── web/          # Aplicação front-end em React + TypeScript + Vite + Tailwind
├── api/          # API back-end em Java + Spring Boot (monolito modular hexagonal)
├── deploy/       # Pilha de produção (Docker Compose + Traefik + scripts)
├── docs/         # Especificação de produto, guidelines transversais e notas de design
├── .agents/      # Skills e hooks de automação para agentes
├── .lefthook/    # Scripts dos Git hooks locais
├── lefthook.yml  # Configuração do Lefthook (pre-commit, commit-msg, pre-push)
├── package.json  # Pacote raiz dedicado ao Lefthook
├── AGENTS.md     # Regras operacionais do monorepo
└── README.md
```

| Módulo | Descrição | Documentação | Regras do Agente |
| :--- | :--- | :--- | :--- |
| `web/` | Interface web em React (pt-BR) | [web/README.md](./web/README.md) | [web/AGENTS.md](./web/AGENTS.md) |
| `api/` | API REST em Java + PostgreSQL | [api/README.md](./api/README.md) | [api/AGENTS.md](./api/AGENTS.md) |
| `deploy/` | Implantação em produção (Docker Compose + Traefik) | [deploy/README.md](./deploy/README.md) | [deploy/AGENTS.md](./deploy/AGENTS.md) |
| `docs/` | Produto, política editorial, imagens Docker e design notes | [docs/product/README.md](./docs/product/README.md) | [AGENTS.md](./AGENTS.md) |

---

## Início Rápido (Local)

```bash
# 1. Instalar Git hooks locais na raiz (Lefthook)
pnpm install

# 2. Subir PostgreSQL local (dev + banco de teste)
docker compose -f api/docker/docker-compose.yml up -d postgres postgres-test

# 3. Rodar o gate da API (em api/)
./mvnw -ntp spotless:apply verify

# 4. Instalar e rodar o front-end (em web/)
pnpm install
pnpm dev      # http://localhost:3000
```

---

## Diretrizes e Produto

- **Especificação de produto, domínio e assistente de IA:** [docs/product/README.md](./docs/product/README.md)
- **Política editorial e padrões transversais:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Geração e publicação de imagens Docker:** [docs/guidelines/docker-images.md](./docs/guidelines/docker-images.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)

---

## Autor

**Brendhon Moreira**

[LinkedIn](https://www.linkedin.com/in/brendhon-moreira) | [GitHub](https://github.com/Brendhon)
