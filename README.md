<p align="center">
  <img src="./web/public/logo.svg" alt="Logo do Poente" width="96" />
</p>

<h1 align="center">Poente</h1>

<p align="center">
  <strong>Planejador de viagens pessoal com um agente de viagens de IA embutido: o Atlas.</strong>
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="Java" src="https://img.shields.io/badge/Java-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" />
  <img alt="Spring Boot" src="https://img.shields.io/badge/Spring_Boot-6DB33F?style=for-the-badge&logo=springboot&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white" />
  <img alt="Google Cloud Run" src="https://img.shields.io/badge/Cloud_Run-4285F4?style=for-the-badge&logo=googlecloud&logoColor=white" />
</p>

<p align="center">
  <a href="#-sobre-o-projeto">Sobre</a> •
  <a href="#-funcionalidades">Funcionalidades</a> •
  <a href="#-atlas-o-assistente-de-ia">Atlas</a> •
  <a href="#-tecnologias">Tecnologias</a> •
  <a href="#-arquitetura">Arquitetura</a> •
  <a href="#-como-executar">Como executar</a> •
  <a href="#-desenvolvido-com-agentes-de-ia">Agentes de IA</a> •
  <a href="#-autor">Autor</a>
</p>

---

## 🌅 Sobre o Projeto

O **Poente** centraliza tudo o que envolve planejar uma viagem: roteiro dia a dia, busca de lugares reais, viajantes, orçamento estimado, compartilhamento do roteiro e um assistente conversacional de IA que planeja junto com você, em português, como um agente de viagens de verdade.

O projeto é um **monorepo** com um front-end em **React + TypeScript** e uma API em **Java + Spring Boot**, publicado no **Google Cloud Run** com banco **PostgreSQL serverless (Neon)**.

---

## ✨ Funcionalidades

- 🔐 **Login com Google** e onboarding de perfil no primeiro acesso (ritmo, interesses, mobilidade).
- 🧳 **Painel de viagens** com criação, edição e configurações de cada viagem.
- 🗓️ **Roteiro agrupado por dia**, com criação de atividades em etapas, status de cada atividade (da ideia à reserva) e movimentação de atividades entre dias.
- 📍 **Busca de lugares reais** via Google Places API, sempre pelo servidor, com reaproveitamento de locais de viagens anteriores.
- 👨‍👩‍👧 **Viajantes**: cadastro de viajantes salvos, lista por viagem e participação por atividade.
- 💸 **Orçamento estimado** na moeda da viagem: custos por atividade e gastos gerais, com total e média por viajante.
- 🔗 **Compartilhamento**: link público somente leitura do roteiro, mensagem pronta para enviar alterações e agenda da viagem por link `.ics` (Google, Apple, Outlook).
- 📱 **PWA instalável**, com layout mobile-first e tema escuro.

---

## 🤖 Atlas, o Assistente de IA

O **Atlas** é o coração do Poente: um especialista em viagens que conversa em pt-BR e age sobre os dados reais do planejamento.

- **Conhece o contexto:** consulta o perfil do usuário, os dados da viagem e o roteiro atual antes de responder, perguntando apenas o que falta.
- **Planeja com ou sem viagem criada:** começa uma conversa do zero e cria a viagem quando você confirma.
- **Propõe, você confirma:** toda alteração (criar viagem, adicionar ou mover atividades, ajustar participantes) chega como um cartão de proposta que só é aplicado após confirmação.
- **Busca lugares verificáveis** pelo Google Places e responde perguntas atuais (clima, eventos, horários) com **grounding no Google Search**, citando as fontes.
- **Respostas em streaming** via Server-Sent Events, com blocos estruturados (`question`, `options`, `proposal`).
- **Roteamento de modelos por tarefa:** modelos leves para classificação e compactação de histórico, modelos mais fortes para planejamento e resposta, e um modo **Caprichado** com raciocínio mais profundo.
- **Transparência:** mostra por conversa os modelos usados, o consumo de tokens com custo estimado e a latência de cada resposta.

> A especificação completa está em [docs/product/ai-assistant.md](./docs/product/ai-assistant.md).

---

## 🚀 Tecnologias

### Front-end ([`web/`](./web/README.md))

- [React](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite](https://vitejs.dev/)
- [Tailwind CSS](https://tailwindcss.com/) + [Radix UI](https://www.radix-ui.com/) + [Lucide](https://lucide.dev/)
- [TanStack Query](https://tanstack.com/query) + [Axios](https://axios-http.com/)
- [React Router](https://reactrouter.com/)
- [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/)
- [React Markdown](https://github.com/remarkjs/react-markdown) para as respostas do Atlas
- [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/)

### Back-end ([`api/`](./api/README.md))

- [Java](https://openjdk.org/) + [Spring Boot](https://spring.io/projects/spring-boot)
- [Spring Security](https://spring.io/projects/spring-security) (Google Sign-In + JWT de sessão)
- [Spring Data JPA](https://spring.io/projects/spring-data-jpa) + [PostgreSQL](https://www.postgresql.org/)
- [Flyway](https://flywaydb.org/) para migrations
- [springdoc-openapi](https://springdoc.org/) (Swagger UI)
- [JUnit](https://junit.org/) + [ArchUnit](https://www.archunit.org/) com testes em PostgreSQL real

### Inteligência Artificial e APIs externas

- [Google Gemini](https://ai.google.dev/) via SDK oficial `google-genai`
- Grounding com Google Search
- [Google Places API](https://developers.google.com/maps/documentation/places/web-service)
- [Google Identity Services](https://developers.google.com/identity)

### Infraestrutura e DevOps

- [Docker](https://www.docker.com/) + Docker Compose
- [Google Cloud Run](https://cloud.google.com/run) + Artifact Registry + Secret Manager
- [Neon](https://neon.tech/) (PostgreSQL serverless)
- [GitHub Actions](https://github.com/features/actions) (gates por módulo e deploy automático)
- [Lefthook](https://lefthook.dev/) (Git hooks: lint, formatação, Conventional Commits e guarda de segredos)
- [pnpm](https://pnpm.io/) + [Maven](https://maven.apache.org/)

---

## 🧱 Arquitetura

```text
┌──────────────┐   HTTPS / SSE    ┌──────────────────────────────┐      ┌────────────────┐
│  web (React) │ ───────────────▶ │  api (Spring Boot)           │ ───▶ │  PostgreSQL    │
│  PWA, pt-BR  │ ◀─────────────── │  auth · trips · places ·     │      │  (Neon)        │
└──────────────┘                  │  assistant (Atlas)           │      └────────────────┘
                                  └──────────────┬───────────────┘
                                                 │
                                   Gemini · Google Places · Google Search
```

- A **API** é um monolito modular com bounded contexts em **arquitetura hexagonal**; as fronteiras entre camadas são verificadas por testes com ArchUnit.
- Todas as chaves de IA e do Google ficam **apenas no servidor**; o front-end nunca as recebe.
- Cada usuário só enxerga os próprios dados: o isolamento por dono é regra de toda consulta.

```text
Poente/
├── web/          # Front-end React + TypeScript + Vite + Tailwind
├── api/          # API Java + Spring Boot (monolito modular hexagonal)
├── docs/         # Especificação de produto, deploy, guidelines e design notes
├── scripts/      # Orquestração do ambiente local integrado
├── .agents/      # Skills compartilhadas pelos agentes de IA (Claude Code, Codex, Antigravity)
├── .lefthook/    # Scripts dos Git hooks locais
└── lefthook.yml  # pre-commit, commit-msg e pre-push
```

---

## 💻 Como Executar

### Pré-requisitos

- **Git**
- **Node.js e pnpm**, nas versões mínimas de [`package.json`](./package.json) (ative o pnpm com `corepack enable`)
- **JDK** na versão declarada em [`api/pom.xml`](./api/pom.xml) (o Maven Wrapper `./mvnw` já vem no repositório)
- **Docker e Docker Compose**, para o PostgreSQL local de desenvolvimento e de testes

### Passo a passo

```bash
# 1. Clonar o repositório
git clone https://github.com/Brendhon/Poente.git
cd Poente

# 2. Instalar os Git hooks (Lefthook) e as dependências do front-end
pnpm install
pnpm --dir web install

# 3. Criar o .env local do front-end (preencha VITE_GOOGLE_CLIENT_ID)
cp web/.env.example web/.env.local

# 4. Subir tudo: PostgreSQL no Docker + API em :8080 + Web em :3000
pnpm dev
```

O `pnpm dev` aguarda o healthcheck do PostgreSQL local e roda API e Web no mesmo terminal (`Ctrl+C` encerra ambos). Para habilitar o Atlas e a busca de lugares, configure `GEMINI_API_KEY` e `GOOGLE_PLACES_API_KEY` em `api/.env` — veja [api/README.md](./api/README.md) e [web/README.md](./web/README.md).

### Scripts da raiz

| Script | O que faz |
| :--- | :--- |
| `pnpm dev` | Sobe o PostgreSQL de dev e executa API (`:8080`) + Web (`:3000`) em paralelo |
| `pnpm dev:api` | Sobe o PostgreSQL de dev e executa apenas a API |
| `pnpm dev:web` | Prepara o `web/` se necessário e executa apenas o front-end |
| `pnpm db:up` | Sobe `postgres` (dev) e `postgres-test` (testes) em segundo plano |
| `pnpm db:down` | Para e remove os containers locais |

### Validação (gates)

```bash
pnpm db:up                                 # bancos locais
cd api && ./mvnw -ntp spotless:apply verify # gate da API (Windows: .\mvnw.cmd ...)
pnpm --dir web gate                         # gate do Web (a partir da raiz)
```

<details>
<summary><strong>Symlinks no Windows (skills dos agentes)</strong></summary>

<br />

`.claude/skills` é um symlink para `.agents/skills`. Com `core.symlinks=false` (comum no Git para Windows), o link vira um arquivo de texto e as skills deixam de ser encontradas. Para corrigir em um clone existente:

```bash
git config core.symlinks true
git checkout -- .claude/skills
```

No Windows, criar symlinks também exige o Modo de Desenvolvedor ou um terminal como administrador.

</details>

---

## 🧠 Desenvolvido com Agentes de IA

O Poente também é um laboratório de desenvolvimento assistido por IA. Todo o projeto foi construído na **[Orca IDE](https://github.com/stablyai/orca)** com **três agentes diferentes** trabalhando no mesmo repositório, para comparar na prática as diferenças e as vantagens de cada um:

- **[Claude Code](https://www.anthropic.com/claude-code)** (Anthropic)
- **[Codex](https://openai.com/codex/)** (OpenAI)
- **[Antigravity](https://antigravity.google/)** (Google)

A Orca atua como **orquestradora**: cada tarefa roda em sua própria worktree e terminal, e um agente pode delegar uma etapa a outro para aproveitar o ponto forte de cada um. Um exemplo é a revisão de código: a skill [`poente-review`](./.agents/skills/poente-review/SKILL.md) usa o code review nativo do Claude Code quando ele está disponível e, quando o agente atual não tem um, delega a análise a um worker Claude dentro da Orca, que revisa as mudanças com um olhar independente.

Para que os três agentes sigam as mesmas regras, o repositório concentra o conhecimento em arquivos compartilhados:

- **[`AGENTS.md`](./AGENTS.md)** em cada módulo, como ponto de entrada comum com as regras de arquitetura, idioma, commits e validação.
- **Skills em [`.agents/skills/`](./.agents/skills)** com os fluxos de trabalho do projeto: entrega de tarefa de ponta a ponta, contrato entre `api/` e `web/`, revisão, checagem no navegador e gates de validação.
- **Backlog no Notion**, lido e atualizado pelos agentes via MCP, com critérios de aceite por tarefa.

A ideia é seguir aprendendo, na prática, formas melhores de ganhar produtividade com IA sem abrir mão de revisão, testes e qualidade.

---

## 📚 Documentação

| Assunto | Onde |
| :--- | :--- |
| Front-end: execução, variáveis e Docker | [web/README.md](./web/README.md) |
| Back-end: execução, variáveis e Docker | [api/README.md](./api/README.md) |
| Produto, domínio e assistente de IA | [docs/product/README.md](./docs/product/README.md) |
| Deploy em produção (Cloud Run + Neon) | [docs/deploy.md](./docs/deploy.md) |
| Imagens Docker | [docs/guidelines/docker-images.md](./docs/guidelines/docker-images.md) |
| Política editorial e padrões transversais | [docs/guidelines/README.md](./docs/guidelines/README.md) |
| Notas de design | [docs/design-notes/README.md](./docs/design-notes/README.md) |
| Regras para agentes de IA | [AGENTS.md](./AGENTS.md) |

---

## 👨‍💻 Autor

Feito por **Brendhon Moreira**.

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/brendhon-moreira)
[![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Brendhon)
