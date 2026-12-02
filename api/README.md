# Poente — API (Back-end)

API back-end do **Poente**, construída em **Java** e **Spring Boot** como monolito modular com bounded contexts hexagonais (`auth`, `trips`, `places`, `assistant`, `shared`) e persistência em **PostgreSQL** gerenciada pelo **Flyway**.

## Como Executar

Todos os comandos abaixo assumem o diretório `api/`:

```bash
# Subir PostgreSQL de desenvolvimento (5438) e de testes em memória (5439)
docker compose -f docker/docker-compose.yml up -d postgres postgres-test

# Formatar, compilar, rodar testes em Postgres real e ArchUnit (no JDK 25 local)
./mvnw -ntp spotless:apply verify      # Windows PowerShell: .\mvnw.cmd -ntp spotless:apply verify

# Subir a API localmente
./mvnw spring-boot:run
# Healthcheck: http://localhost:8080/actuator/health -> {"status":"UP"}
# Swagger UI (apenas fora de prod): http://localhost:8080/swagger-ui.html
```

O gate roda no **JDK 25 local** (o Docker é usado apenas para subir o `postgres-test`, mantendo o ciclo rápido e simples — veja [docs/guidelines/quality.md](./docs/guidelines/quality.md)).

### Recriar bancos locais (dev e teste)

O serviço `postgres` (desenvolvimento, porta `5438`) persiste dados no volume `poente_local_postgres_data`, enquanto o `postgres-test` (porta `5439`) roda em `tmpfs` (zerado ao recriar o container). Se o histórico local do Flyway divergir (por exemplo, após uma consolidação de baseline antes de produção), remova os containers e volumes e suba novamente:

```bash
# A partir da raiz do monorepo
docker compose -f api/docker/docker-compose.yml down -v && pnpm db:up

# Ou a partir de api/
docker compose -f docker/docker-compose.yml down -v && docker compose -f docker/docker-compose.yml up -d --wait postgres postgres-test
```

Após remover ou consolidar migrations, rode `./mvnw -ntp clean spotless:apply verify` (ou `./mvnw clean spring-boot:run`) para limpar arquivos antigos em `target/classes/db/migration/`.

## Variáveis de Ambiente Principais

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

## Imagem Docker

```bash
api/docker/scripts/build.sh                                    # poente-api:<versão do pom.xml>
DOCKER_USERNAME=u DOCKER_TOKEN=t api/docker/scripts/push.sh <org>

# Stack local completa (PostgreSQL + API buildada do código-fonte)
docker compose -f api/docker/docker-compose.yml up -d --build
```

## Documentação e Padrões

- **Regras do módulo:** [AGENTS.md](./AGENTS.md)
- **Convenções e DoD de isolamento por usuário:** [docs/CONVENTIONS.md](./docs/CONVENTIONS.md)
- **Guidelines de back-end:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
