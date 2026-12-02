# Poente — Web (Front-end)

Aplicação front-end do **Poente** em **pt-BR**, construída com **React**, **TypeScript**, **Vite** e **Tailwind CSS**.

## Responsabilidade

Interface do usuário para organização de viagens, roteiros agrupados por dia, busca de lugares, custos e chat com o assistente de IA, consumindo a API em [`../api`](../api/README.md) via variáveis de ambiente de build (`VITE_*`).

## Como Executar

```bash
cd web
pnpm install
cp .env.example .env.local  # preencha VITE_GOOGLE_CLIENT_ID
pnpm dev                    # http://localhost:3000
```

### Scripts

| Script | O que faz |
| :--- | :--- |
| `pnpm dev` | Servidor de desenvolvimento na porta `3000` |
| `pnpm build` | Checagem de tipos + build de produção em `dist/` |
| `pnpm preview` | Serve o bundle gerado em `dist/` localmente |
| `pnpm type-check` / `pnpm lint` / `pnpm format:check` / `pnpm test` | Etapas individuais de validação |
| `pnpm gate` | Validação completa (`type-check`, `lint`, `format:check`, `test`, `build`) |

## Configuração de Ambiente (`VITE_*`)

As variáveis abaixo são lidas pelo Vite em tempo de build/dev (via `web/.env.local` localmente ou build args no Docker) e validadas com Zod no `vite.config.ts` — qualquer variável ausente ou inválida **falha o build**:

| Variável | Exemplo (dev) | Descrição |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `http://localhost:8080` | URL base da API consumida pelo cliente HTTP |
| `VITE_GOOGLE_CLIENT_ID` | `CHANGE_ME_GOOGLE_CLIENT_ID` | Client ID público do Google Identity Services |

Para o login com Google em desenvolvimento local (Google Identity Services em modo popup), cadastre `http://localhost:3000` e `http://localhost` em **Origens JavaScript autorizadas** no Google Cloud Console (e `https://<WEB_HOST>` em produção).

## Imagem Docker

A imagem do `web/` é construída **por ambiente**, com os valores `VITE_*` embutidos no bundle durante o build:

```bash
VITE_API_BASE_URL=https://api.example.com VITE_GOOGLE_CLIENT_ID=... web/docker/scripts/build.sh
DOCKER_USERNAME=u DOCKER_TOKEN=t web/docker/scripts/push.sh <org>

# Preview local com Nginx (usa defaults locais se VITE_* não forem passados)
docker compose -f web/docker/docker-compose.yml up -d --build
```

## Documentação e Padrões

- **Regras do módulo:** [AGENTS.md](./AGENTS.md)
- **Guidelines de front-end:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
