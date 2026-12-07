# Poente — Deploy (Produção)

Documentação de implantação em produção do **Poente** no **Google Cloud Run** (serviços `poente-api` e `poente-web` em `southamerica-east1`) com banco **PostgreSQL no Neon** (AWS São Paulo). As imagens são construídas pelos scripts de [`../api`](../api/README.md) e [`../web`](../web/README.md) e publicadas no **Google Artifact Registry**.

---

## Topologia e Parâmetros

| Componente | Onde roda | Recursos / Limites | Porta e Healthcheck |
|---|---|---|---|
| `poente-api` | Cloud Run (`southamerica-east1`) | `1 vCPU`, `1 GiB`, `min=0`, `max=1`, cobrança por solicitação + Startup CPU boost, timeout `3600 s` | Porta `8080`, startup probe HTTP `/actuator/health` |
| `poente-web` | Cloud Run (`southamerica-east1`) | `1 vCPU`, `512 MiB`, `min=0`, `max=1`, cobrança por solicitação | Porta `80`, startup probe HTTP `/health` |
| Banco PostgreSQL | Neon Free (AWS São Paulo) | Conexão direta sem `-pooler`, `?sslmode=require`, histórico de 6 h | — |
| Imagens | Artifact Registry (`southamerica-east1`) | Repositório `poente` (`southamerica-east1-docker.pkg.dev/triphold/poente`), política mantendo 2 versões | Tags fixas (`poente-api:<versão>`, `poente-web:<versão>`) |

---

## Deploy Contínuo (GitHub Actions)

O workflow [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) executa o CI em `push` e `pull_request` para `main` e `dev`, e executa o CD somente na `main`:

- **Gatilho seletivo por módulo:** em `push` para `main`, o job `changes` detecta alterações em `api/**` e `web/**`. Cada módulo só é publicado e implantado se o próprio gate (`api` ou `web`) e o job `deploy` passarem.
- **Redeploy manual:** `workflow_dispatch` na `main` aceita os inputs `deploy_api` e `deploy_web` para reimplantar sem alteração de código.
- **Autenticação sem chave JSON:** os jobs de deploy usam **Workload Identity Federation (OIDC)** (`github-pool` / `github-provider`, restrito a `refs/heads/main`) assumindo a conta `github-actions-deploy` com `roles/artifactregistry.writer`, `roles/run.developer` e `roles/iam.serviceAccountUser` nas contas de runtime dos serviços.
- **Tag fixa pela versão:** os próprios scripts `build.sh` e `push.sh` leem a versão de `api/pom.xml` e `web/package.json` (nunca `:latest`), portanto incremente a versão do módulo antes de mesclar na `main` para não sobrescrever a tag anterior no Artifact Registry.

### Variáveis do repositório no GitHub (`Actions → Variables`)

| Variável | Finalidade |
|---|---|
| `GCP_PROJECT_ID` | ID do projeto GCP (`triphold`) |
| `GCP_REGION` | Região do Cloud Run e Artifact Registry (`southamerica-east1`) |
| `GCP_ARTIFACT_REGISTRY` | Caminho do repositório Docker (`southamerica-east1-docker.pkg.dev/triphold/poente`) |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Resource name completo do provider OIDC (`projects/.../providers/github-provider`) |
| `GCP_SERVICE_ACCOUNT` | E-mail da service account de deploy (`github-actions-deploy@triphold.iam.gserviceaccount.com`) |
| `VITE_APP_URL` | URL pública do `poente-web` sem barra final (build arg público para Open Graph/links) |
| `VITE_API_BASE_URL` | URL pública da `poente-api` (build arg público do `web`) |
| `VITE_GOOGLE_CLIENT_ID` | Client ID público do OAuth Google (build arg público do `web`) |

---

## Publicação Manual de Imagens

### 1. Autenticar `gcloud` e Docker (uma vez por máquina)

```bash
gcloud auth login
gcloud config set project triphold
gcloud auth configure-docker southamerica-east1-docker.pkg.dev
```

### 2. API (`poente-api`)

```bash
bash api/docker/scripts/build.sh
bash api/docker/scripts/push.sh southamerica-east1-docker.pkg.dev/triphold/poente
```

### 3. Web (`poente-web`)

As variáveis `VITE_*` são públicas e embutidas no bundle durante o build:

```bash
VITE_APP_URL=https://<url-do-web>.run.app \
VITE_API_BASE_URL=https://<url-da-api>.run.app \
VITE_GOOGLE_CLIENT_ID=<seu-google-client-id> \
bash web/docker/scripts/build.sh

bash web/docker/scripts/push.sh southamerica-east1-docker.pkg.dev/triphold/poente
```

Depois do push, atualize a revisão do serviço correspondente no Cloud Run apontando para a nova tag fixa (sem `:latest`).

---

## Segredos, Variáveis e Acessos

### Secret Manager

A conta de serviço da revisão do Cloud Run precisa do papel `roles/secretmanager.secretAccessor`. Ao rotacionar um segredo, desative ou destrua a versão anterior para não exceder 6 versões ativas/mês.

| Secret no GCP | Variável de ambiente na `poente-api` |
|---|---|
| `poente-db-password` | `DB_PASSWORD` |
| `poente-session-jwt-secret` | `SESSION_JWT_SECRET` |
| `poente-gemini-api-key` | `GEMINI_API_KEY` |
| `poente-google-places-api-key` | `GOOGLE_PLACES_API_KEY` |
| `poente-calendar-feed-secret` | `CALENDAR_FEED_SECRET` |

Gere a chave da agenda com `openssl rand -hex 32` e encaminhe a saída diretamente para a entrada do Secret Manager. Mantenha-a entre revisões: a rotação invalida todos os links de agenda existentes.

### Variáveis de ambiente na `poente-api`

- `SPRING_PROFILES_ACTIVE=prod` *(obrigatório: ativa Hikari `minimum-idle=0`, desliga Swagger e remove defaults de dev)*
- `DB_URL=jdbc:postgresql://<host-direto-neon>/poente?sslmode=require` *(sem `-pooler` e sem credenciais na URL)*
- `DB_USER=<usuario-neon>`
- `GOOGLE_CLIENT_ID=<seu-google-client-id>`
- `CORS_ALLOWED_ORIGINS=https://<origem-do-web>`
- `GOOGLE_PLACES_PHOTO_MONTHLY_BUDGET` *(opcional, padrão `950` em `application-prod.yml`)*: limite mensal de fotos cobradas do Place Photos, abaixo da cota gratuita mensal desse SKU. A contagem fica na tabela `place_photo_usage` (mês em UTC); ao atingir o limite, a API responde sem fotos (`budgetExhausted: true`) e registra um aviso `Monthly place photo budget reached` uma vez por mês. Não é segredo.

### OAuth do Google

- **Google OAuth Client:** adicionar a origem pública do web em **APIs e serviços → Credenciais → ID do cliente OAuth → Origens JavaScript autorizadas**.

### Logs da assinatura de agenda

Antes de liberar a rota pública da agenda, exclua seus registros `run.googleapis.com/requests` nos sinks que os armazenam ou exportam, incluindo `_Default`. Filtre pela rota e pelo serviço, sem incluir tokens na regra:

```text
resource.type="cloud_run_revision"
resource.labels.service_name="poente-api"
logName="projects/triphold/logs/run.googleapis.com%2Frequests"
httpRequest.requestUrl:"/calendar/"
```

Confirme a exclusão com uma requisição de token inválido e confira a ausência da URL de teste na vista `_AllLogs` do bucket `_Default`. Para acompanhar as consultas, use os registros `calendar_feed` da aplicação, que omitem o endereço da assinatura. Cruze as leituras bem-sucedidas com as instâncias e o uso faturável no Cloud Run e com o consumo de compute no Neon.

---

## Rollback (Cloud Run)

Para voltar `poente-api` ou `poente-web` à revisão anterior saudável:

- **Console GCP:** **Cloud Run** → serviço (`poente-api` ou `poente-web`) → aba **Revisões** → selecionar a revisão anterior saudável → **Gerenciar tráfego** → direcionar `100%` do tráfego.
- **`gcloud` CLI:**

```bash
# Listar revisões recentes (substitua poente-api por poente-web quando aplicável)
gcloud run revisions list \
  --service=poente-api \
  --region=southamerica-east1 \
  --project=triphold

# Direcionar 100% do tráfego para a revisão anterior saudável
gcloud run services update-traffic poente-api \
  --region=southamerica-east1 \
  --project=triphold \
  --to-revisions=<revisao-anterior>=100
```

> **Tráfego após rollback:** o comando `--to-revisions=<revisao-anterior>=100` fixa 100% do tráfego na revisão informada. O próximo deploy via CI/CD na `main` restaura automaticamente o roteamento para `LATEST` (`--to-latest`), ou você pode restaurá-lo manualmente com `gcloud run services update-traffic <serviço> --to-latest --region=southamerica-east1 --project=triphold`.

> **Atenção a contratos e migrations:** se a release alterou o contrato HTTP entre `poente-api` e `poente-web`, reverta ambos os serviços. Reverter a revisão da `poente-api` não desfaz migrations Flyway já aplicadas no Neon; se o deploy defeituoso alterou o schema de forma incompatível, execute o rollback da `poente-api` **antes** do restore do banco para impedir que o próximo cold start reaplique a mesma migration.

---

## Backup e Restore do Banco (Neon)

### Backup manual antes de deploy com migration (`pg_dump`)

O plano Neon Free mantém histórico point-in-time de apenas **6 h**, e migrations Flyway em `api/src/main/resources/db/migration/` são imutáveis (*forward-only*). Antes de publicar um deploy que adicione migration, gere um dump manual usando o host direto do Neon (sem `-pooler` e com `?sslmode=require`):

```bash
pg_dump "postgresql://<usuario-neon>@<host-direto-neon>/poente?sslmode=require" \
  --format=custom --file="poente-backup-$(date +%Y%m%d-%H%M).dump"
```

Para restaurar um backup manual fora da janela de 6 h, limpe antes os objetos criados após o dump (por exemplo, recriando o schema `public` com `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` ou restaurando em uma branch/banco limpo), pois `pg_restore --clean` remove apenas os objetos presentes no próprio dump e pode falhar em chaves estrangeiras adicionadas depois dele:

```bash
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="postgresql://<usuario-neon>@<host-direto-neon>/poente?sslmode=require" \
  poente-backup-<timestamp>.dump
```

### Restore point-in-time no Neon (janela de 6 h)

No Console do Neon (**Branches → `production` (ou a branch principal do projeto) → Restore**), há duas opções dentro da janela de 6 h:

1. **Restaurar a branch `production` para um horário:** reverte a branch diretamente para o timestamp escolhido (o Neon cria automaticamente uma branch de backup com o estado anterior).
2. **Criar branch a partir de um horário:** cria uma nova branch no timestamp escolhido para inspecionar dados ou extrair registros sem interromper a produção.

---

## Monitoramento de Cotas e Custos

| Serviço | Onde acompanhar | O que observar |
|---|---|---|
| **GCP** (`Cloud Run`, `Artifact Registry`, `Secret Manager`, egress) | Console GCP → **Faturamento → Relatórios** e **Faturamento → Orçamentos e alertas** (projeto `triphold`) | Manter alerta de orçamento ativo e acompanhar uso, descontos de free tier e egress de `southamerica-east1`. |
| **Neon** (PostgreSQL Free) | Console Neon → **Project Dashboard / Usage** | Acompanhar horas mensais de compute e armazenamento; o plano Free não envia alertas por e-mail e limites aparecem como erro na API. |
| **Google Places API (New)** | Console GCP → **APIs e serviços → APIs e serviços ativados → Places API (New) → Métricas / Cotas** (e **Faturamento → Relatórios**) | Acompanhar volume de requisições e custo por SKU da Places API. O SKU Place Photos tem um limite próprio na API (`GOOGLE_PLACES_PHOTO_MONTHLY_BUDGET`); confira o uso do mês com `select * from place_photo_usage order by month desc` no Neon. |
| **Gemini API** (Atlas) | Google AI Studio (`aistudio.google.com`) → **Usage & Billing** / **API keys** | Acompanhar consumo de tokens, requisições e limites de taxa (*rate limits*). |

---

## Documentação Relacionada

- **Regras do monorepo e invariantes de deploy:** [../AGENTS.md](../AGENTS.md)
- **Padrão de imagens Docker:** [./guidelines/docker-images.md](./guidelines/docker-images.md)
- **Estudo da topologia de deploy:** [./studies/deploy-strategy/study.md](./studies/deploy-strategy/study.md)
