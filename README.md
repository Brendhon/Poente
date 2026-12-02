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
├── .claude/      # Symlink das skills de .agents/ para o Claude Code
├── .lefthook/    # Scripts dos Git hooks locais
├── scripts/      # Orquestração do ambiente local integrado
├── lefthook.yml  # Configuração do Lefthook (pre-commit, commit-msg, pre-push)
├── package.json  # Scripts de desenvolvimento integrado e instalação do Lefthook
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

## Pré-requisitos

Antes de rodar o projeto localmente, garanta que sua máquina tenha instalados:

- **Git** — controle de versão e execução dos Git hooks locais.
- **Node.js e pnpm** — execução dos scripts da raiz, Git hooks e front-end `web/`, nas versões mínimas definidas em [`package.json`](./package.json) (o `pnpm` pode ser ativado com `corepack enable`).
- **JDK** — compilação e execução local da API em `api/`, na versão declarada em [`api/pom.xml`](./api/pom.xml) (o Maven Wrapper `./mvnw` / `mvnw.cmd` já está incluído no repositório).
- **Docker e Docker Compose** — execução local das instâncias PostgreSQL de desenvolvimento e de testes ([`api/docker/docker-compose.yml`](./api/docker/docker-compose.yml)).

### Symlinks (skills dos agentes)

O diretório `.claude/skills` é um symlink para `.agents/skills`, para que o Claude Code use as mesmas skills dos outros agentes. Com `core.symlinks=false` (padrão comum no Git para Windows), o Git cria o link como um arquivo de texto comum e as skills deixam de ser encontradas. Para corrigir em um clone existente:

```bash
git config core.symlinks true
git checkout -- .claude/skills
```

No Windows, criar symlinks também exige o Modo de Desenvolvedor ativado ou um terminal com privilégios de administrador.

---

## Início Rápido (Local)

```bash
# 1. Instalar Git hooks locais na raiz (Lefthook) e dependências do front-end
pnpm install
pnpm --dir web install

# 2. Copiar o .env local do front-end (preencha VITE_GOOGLE_CLIENT_ID para login com Google)
cp web/.env.example web/.env.local

# 3. Subir o ambiente híbrido completo (PostgreSQL no Docker + API em :8080 + Web em :3000)
pnpm dev
```

O comando `pnpm dev` aguarda o healthcheck do PostgreSQL local (`5438`) e executa a API e o Web em paralelo no mesmo terminal (`Ctrl+C` encerra ambos). Para configurar `VITE_GOOGLE_CLIENT_ID` em `web/.env.local` ou chaves opcionais (`GOOGLE_CLIENT_ID`, `GEMINI_API_KEY`, `GOOGLE_PLACES_API_KEY` em `api/.env`), consulte [`web/README.md`](./web/README.md) e [`api/README.md`](./api/README.md).

### Scripts da Raiz

| Script | O que faz |
| :--- | :--- |
| `pnpm dev` | Sobe o PostgreSQL de dev e executa API (`:8080`) + Web (`:3000`) em paralelo |
| `pnpm dev:api` | Sobe o PostgreSQL de dev e executa apenas a API (`:8080`) |
| `pnpm dev:web` | Prepara o `web/` se necessário e executa apenas o front-end (`:3000`) |
| `pnpm db:up` | Sobe `postgres` (dev) e `postgres-test` (testes) em segundo plano |
| `pnpm db:down` | Para e remove os containers locais do Compose da API |

### Validação (Gates)

```bash
# Subir os bancos locais
pnpm db:up

# Gate da API (em api/)
./mvnw -ntp spotless:apply verify      # Windows PowerShell: .\mvnw.cmd -ntp spotless:apply verify

# Gate do Web (da raiz)
pnpm --dir web gate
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
