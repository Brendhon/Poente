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

## Variáveis de Ambiente Principais

| Variável | Padrão (dev) | Obrigatória em `prod` | Descrição |
| :--- | :--- | :---: | :--- |
| `SERVER_PORT` | `8080` | Não | Porta HTTP da API |
| `DB_HOST` / `DB_PORT` / `DB_NAME` | `localhost` / `5438` / `poente` | Sim | Endereço e nome do banco PostgreSQL |
| `DB_USER` / `DB_PASSWORD` | `poente` / `poente` | Sim | Credenciais do banco |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | **Sim** | Origens permitidas para o front-end |
| `SESSION_JWT_SECRET` | valor de dev | **Sim** | Segredo de assinatura do JWT de sessão |
| `GOOGLE_CLIENT_ID` | valor de dev | **Sim** | Client ID OAuth2 do Google Sign-In |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | vazio / `conforme [application.yml](src/main/resources/application.yml)` | **Sim** | Chave do Gemini e modelo de classificação, planejamento, compactação e busca na web (servidor) |
| `GEMINI_REPLY_MODEL` | `conforme [application.yml](src/main/resources/application.yml)` | Não | Modelo das respostas em prosa do Atlas; vazio reutiliza `GEMINI_MODEL` |
| `GEMINI_THINKING_LEVEL` / `GEMINI_REPLY_THINKING_LEVEL` | `MINIMAL` / `MEDIUM` | Não | Nível de raciocínio (`MINIMAL`, `LOW`, `MEDIUM`, `HIGH`) de cada modelo; vazio mantém o padrão do modelo, e o nível precisa ser suportado por ele (o `gemini-3.8-flash` rejeita `MINIMAL`) |
| `GEMINI_DEEP_MODEL` / `GEMINI_DEEP_THINKING_LEVEL` / `GEMINI_DEEP_REPLY_MODEL` / `GEMINI_DEEP_REPLY_THINKING_LEVEL` | vazio | Não | Modelos e níveis do modo **Caprichado** do Atlas (as variáveis acima formam o modo **Rápido**); `GEMINI_DEEP_MODEL` vazio esconde o modo, e `GEMINI_DEEP_REPLY_MODEL` vazio reutiliza `GEMINI_DEEP_MODEL` |
| `GOOGLE_PLACES_API_KEY` | vazio | **Sim** | Chave da Google Places API v1 (servidor) |
| `SPRING_PROFILES_ACTIVE` | — | `prod` | Desabilita Swagger/OpenAPI e exige segredos |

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
