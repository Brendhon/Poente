<p align="center">
  <img src="../web/public/logo.svg" alt="Logo do Poente" width="80" />
</p>

<h1 align="center">Poente — API</h1>

<p align="center">
  Back-end do <strong>Poente</strong>: API REST em Java com o Atlas, um agente de viagens movido a IA generativa.
</p>

<p align="center">
  <img alt="Java" src="https://img.shields.io/badge/Java-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" />
  <img alt="Spring Boot" src="https://img.shields.io/badge/Spring_Boot-6DB33F?style=for-the-badge&logo=springboot&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img alt="Flyway" src="https://img.shields.io/badge/Flyway-CC0200?style=for-the-badge&logo=flyway&logoColor=white" />
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white" />
  <img alt="Swagger" src="https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black" />
</p>

<p align="center">
  <a href="#-sobre">Sobre</a> •
  <a href="#-tecnologias">Tecnologias</a> •
  <a href="#-arquitetura">Arquitetura</a> •
  <a href="#-como-executar">Como executar</a> •
  <a href="#-variáveis-de-ambiente">Variáveis</a> •
  <a href="#-docker">Docker</a> •
  <a href="#-documentação">Documentação</a>
</p>

---

## 🌅 Sobre

API do **Poente**, responsável por autenticação, viagens, roteiros, viajantes, custos, busca de lugares e pelo **Atlas**, o assistente de IA que planeja viagens em conversa e transforma o que o usuário pede em propostas confirmáveis sobre os dados reais.

Destaques:

- 🤖 **Atlas com Google Gemini:** pipeline em etapas (classificação, planejamento, resposta), roteamento de modelo por tarefa, compactação de histórico e streaming via **Server-Sent Events**.
- 🔎 **Grounding no Google Search** para perguntas atuais e **Google Places API** para lugares reais e verificáveis.
- 📊 **Medição de uso da IA:** tokens, custo estimado e latência por resposta.
- 🔐 **Google Sign-In** validado no servidor e sessão com **JWT** próprio; chaves de IA e do Google nunca saem do back-end.
- 🛡️ **Isolamento por usuário** em toda consulta: cada pessoa só acessa os próprios dados.

---

## 🚀 Tecnologias

| Camada | Ferramentas |
| :--- | :--- |
| Base | [Java](https://openjdk.org/), [Spring Boot](https://spring.io/projects/spring-boot) (Web MVC, Validation, Actuator) |
| Segurança | [Spring Security](https://spring.io/projects/spring-security), OAuth2 JOSE (JWT) |
| Persistência | [Spring Data JPA](https://spring.io/projects/spring-data-jpa), [PostgreSQL](https://www.postgresql.org/), [Flyway](https://flywaydb.org/) |
| IA e integrações | [Google Gen AI SDK](https://github.com/googleapis/java-genai) (Gemini), Google Search grounding, [Google Places API](https://developers.google.com/maps/documentation/places/web-service) |
| Documentação da API | [springdoc-openapi](https://springdoc.org/) (Swagger UI) |
| Qualidade | [JUnit](https://junit.org/), Spring Boot Test, [ArchUnit](https://www.archunit.org/), [Spotless](https://github.com/diffplug/spotless) |
| Build e deploy | [Maven](https://maven.apache.org/) Wrapper, [Docker](https://www.docker.com/), [Google Cloud Run](https://cloud.google.com/run), [Neon](https://neon.tech/) |

---

## 🧱 Arquitetura

Monolito modular com **bounded contexts em arquitetura hexagonal**: `auth`, `trips`, `places`, `assistant` e `shared`. Cada contexto separa `domain`, `application` (com suas portas) e `infrastructure` (web, persistência e provedores externos, como o adaptador do Gemini). As regras de dependência entre camadas e contextos são verificadas por testes **ArchUnit** no gate.

Os testes de integração rodam contra um **PostgreSQL real** (`postgres-test`), não contra um banco em memória.

---

## 💻 Como Executar

> Para subir o projeto inteiro (banco + API + Web) de uma vez, use `pnpm dev` na raiz — veja o [README principal](../README.md#-como-executar).

Todos os comandos abaixo assumem o diretório `api/`:

```bash
# Subir PostgreSQL de desenvolvimento (5438) e de testes (5439)
docker compose -f docker/docker-compose.yml up -d postgres postgres-test

# Formatar, compilar, rodar os testes em Postgres real e o ArchUnit
./mvnw -ntp spotless:apply verify      # Windows PowerShell: .\mvnw.cmd -ntp spotless:apply verify

# Subir a API localmente
./mvnw spring-boot:run
```

| Endereço | O que é |
| :--- | :--- |
| `http://localhost:8080/actuator/health` | Healthcheck (`{"status":"UP"}`) |
| `http://localhost:8080/swagger-ui.html` | Swagger UI (desabilitado em `prod`) |

O gate roda no **JDK local**; o Docker serve só para o `postgres-test`, mantendo o ciclo rápido — veja [docs/guidelines/quality.md](./docs/guidelines/quality.md).

<details>
<summary><strong>Recriar bancos locais (dev e teste)</strong></summary>
<br />

O serviço `postgres` (desenvolvimento, porta `5438`) persiste dados no volume `poente_local_postgres_data`, enquanto o `postgres-test` (porta `5439`) roda em `tmpfs` (zerado ao recriar o container). Se o histórico local do Flyway divergir (por exemplo, após uma consolidação de baseline antes de produção), remova os containers e volumes e suba novamente:

```bash
# A partir da raiz do monorepo
docker compose -f api/docker/docker-compose.yml down -v && pnpm db:up

# Ou a partir de api/
docker compose -f docker/docker-compose.yml down -v && docker compose -f docker/docker-compose.yml up -d --wait postgres postgres-test
```

Após remover ou consolidar migrations, rode `./mvnw -ntp clean spotless:apply verify` (ou `./mvnw clean spring-boot:run`) para limpar arquivos antigos em `target/classes/db/migration/`.

</details>

---

## 🔑 Variáveis de Ambiente

Para desenvolvimento local, copie [`.env.example`](./.env.example) para `api/.env` (ignorado pelo Git) e preencha só o que precisar. Deixe comentadas as chaves sem valor: uma chave vazia substitui o padrão do `application.yml` por `""`.

| Variável | Padrão (dev) | Obrigatória em `prod` | Descrição |
| :--- | :--- | :---: | :--- |
| `PORT` / `SERVER_PORT` | `8080` | Não | Porta HTTP da API (`PORT` tem precedência sobre `SERVER_PORT`) |
| `DB_HOST` / `DB_PORT` / `DB_NAME` | `localhost` / `5438` / `poente` | Sim¹ | Endereço e nome do banco PostgreSQL |
| `DB_URL` | — | Não¹ | URL JDBC completa; substitui `DB_HOST`/`DB_PORT`/`DB_NAME` quando o banco exige parâmetros, como o Neon (`jdbc:postgresql://<host-direto>/<banco>?sslmode=require`, sem o host `-pooler`) |
| `DB_USER` / `DB_PASSWORD` | `poente` / `poente` | Sim | Credenciais do banco (também usadas com `DB_URL`) |
| `HIKARI_MIN_IDLE` / `HIKARI_MAX_POOL_SIZE` | `5` / `20` (em `prod`: `0` / `5`) | Não | Pool de conexões; em `prod` nenhuma conexão ociosa fica aberta, para o banco serverless poder suspender |
| `HIKARI_IDLE_TIMEOUT` / `HIKARI_MAX_LIFETIME` / `HIKARI_CONNECTION_TIMEOUT` | padrão do Hikari (em `prod`: `60000` / `240000` / `15000` ms) | Não | Tempos do pool em `prod`; o tempo de vida curto renova conexões derrubadas quando o banco suspende |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | **Sim** | Origens permitidas para o front-end |
| `SESSION_JWT_SECRET` | valor de dev | **Sim** | Segredo de assinatura do JWT de sessão |
| `GOOGLE_CLIENT_ID` | valor de dev | **Sim** | Client ID OAuth2 do Google Sign-In |
| `GEMINI_API_KEY` | vazio | **Sim** | Chave do Gemini (servidor) |
| `GEMINI_LIGHT_MODEL` / `GEMINI_LIGHT_THINKING_LEVEL` / `GEMINI_SEARCH_THINKING_LEVEL` | `gemini-3.5-flash-lite` / `MINIMAL` / `LOW` | Não | Modelo das tarefas leves do Atlas (classificação, compactação e busca na web); a busca tem nível próprio |
| `GEMINI_PLAN_MODEL` / `GEMINI_PLAN_THINKING_LEVEL` | `gemini-4-hydrogen` / `LOW` | Não | Modelo do planejamento (decide ações, propostas e perguntas) |
| `GEMINI_REPLY_MODEL` / `GEMINI_REPLY_THINKING_LEVEL` | `gemini-4-hydrogen` / `MEDIUM` | Não | Modelo das respostas em prosa |
| `GEMINI_DEEP_PLAN_MODEL` / `GEMINI_DEEP_PLAN_THINKING_LEVEL` / `GEMINI_DEEP_REPLY_MODEL` / `GEMINI_DEEP_REPLY_THINKING_LEVEL` | `gemini-4-hydrogen` / `HIGH` | Não | Modo **Caprichado**: substitui só o planejamento e a resposta; se só um for definido, ele serve aos dois; os dois vazios escondem o modo |
| `GOOGLE_PLACES_API_KEY` | vazio | **Sim** | Chave da Google Places API v1 (servidor) |
| `SPRING_PROFILES_ACTIVE` | — | `prod` | Desabilita Swagger/OpenAPI e exige segredos |

¹ Em `prod`, informe `DB_HOST`/`DB_PORT`/`DB_NAME` **ou** `DB_URL`.

Cada nível (`MINIMAL`, `LOW`, `MEDIUM`, `HIGH`, `XHIGH`) precisa ser aceito pelo seu modelo (o `gemini-4-hydrogen` rejeita `MINIMAL`); vazio mantém o padrão do modelo. As rotas por operação ficam em `app.gemini.routes` no [application.yml](src/main/resources/application.yml).

---

## 🐳 Docker

```bash
api/docker/scripts/build.sh                                    # poente-api:<versão do pom.xml>
DOCKER_USERNAME=u DOCKER_TOKEN=t api/docker/scripts/push.sh <org>

# Stack local completa (PostgreSQL + API buildada do código-fonte)
docker compose -f api/docker/docker-compose.yml up -d --build
```

Deploy em produção (Cloud Run + Neon): [../docs/deploy.md](../docs/deploy.md).

---

## 📚 Documentação

- **Regras do módulo (agentes):** [AGENTS.md](./AGENTS.md)
- **Convenções e DoD de isolamento por usuário:** [docs/CONVENTIONS.md](./docs/CONVENTIONS.md)
- **Guidelines de back-end:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)
- **Especificação do Atlas:** [../docs/product/ai-assistant.md](../docs/product/ai-assistant.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
