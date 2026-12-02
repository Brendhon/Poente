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
VITE_API_BASE_URL=https://<url-da-api>.run.app \
VITE_GOOGLE_CLIENT_ID=<seu-google-client-id> \
bash web/docker/scripts/build.sh

bash web/docker/scripts/push.sh southamerica-east1-docker.pkg.dev/triphold/poente
```

Depois do push, atualize a revisão do serviço correspondente no Cloud Run apontando para a nova tag fixa (sem `:latest`).

---

## Segredos, Variáveis e Acessos

### Secret Manager (4 versões ativas ≤ 6 do free tier)

A conta de serviço da revisão do Cloud Run precisa do papel `roles/secretmanager.secretAccessor`. Ao rotacionar um segredo, desative ou destrua a versão anterior para não exceder 6 versões ativas/mês.

| Secret no GCP | Variável de ambiente na `poente-api` |
|---|---|
| `poente-db-password` | `DB_PASSWORD` |
| `poente-session-jwt-secret` | `SESSION_JWT_SECRET` |
| `poente-gemini-api-key` | `GEMINI_API_KEY` |
| `poente-google-places-api-key` | `GOOGLE_PLACES_API_KEY` |

### Variáveis de ambiente na `poente-api`

- `SPRING_PROFILES_ACTIVE=prod` *(obrigatório: ativa Hikari `minimum-idle=0`, desliga Swagger e remove defaults de dev)*
- `DB_URL=jdbc:postgresql://<host-direto-neon>/poente?sslmode=require` *(sem `-pooler` e sem credenciais na URL)*
- `DB_USER=<usuario-neon>`
- `GOOGLE_CLIENT_ID=<seu-google-client-id>`
- `CORS_ALLOWED_ORIGINS=https://<origem-do-web>`

### OAuth do Google e Faturamento

- **Google OAuth Client:** adicionar a origem pública do web em **APIs e serviços → Credenciais → ID do cliente OAuth → Origens JavaScript autorizadas**.
- **Orçamento:** manter alerta de orçamento ativo em **Faturamento → Orçamentos e alertas** no projeto `triphold`.

---

## Documentação Relacionada

- **Regras do monorepo e invariantes de deploy:** [../AGENTS.md](../AGENTS.md)
- **Padrão de imagens Docker:** [./guidelines/docker-images.md](./guidelines/docker-images.md)
- **Estudo da topologia de deploy:** [./studies/deploy-strategy/study.md](./studies/deploy-strategy/study.md)
