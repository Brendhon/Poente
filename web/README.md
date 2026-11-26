# Poente — Web (Front-end)

Aplicação front-end do **Poente** em **pt-BR**, construída com **React**, **TypeScript**, **Vite** e **Tailwind CSS**.

## Responsabilidade

Interface do usuário para organização de viagens, roteiros agrupados por dia, busca de lugares, custos e chat com o assistente de IA, consumindo a API em [`../api`](../api/README.md) via configuração em runtime (`/environment.json`).

## Como Executar

```bash
cd web
pnpm install
cp public/environment.json.example public/environment.json  # preencha googleClientId
pnpm dev          # http://localhost:3000
```

### Scripts

| Script | O que faz |
| :--- | :--- |
| `pnpm dev` | Servidor de desenvolvimento na porta `3000` |
| `pnpm build` | Checagem de tipos + build de produção em `dist/` |
| `pnpm preview` | Serve o bundle gerado em `dist/` localmente |
| `pnpm type-check` / `pnpm lint` / `pnpm format:check` / `pnpm test` | Etapas individuais de validação |
| `pnpm gate` | Validação completa (`type-check`, `lint`, `format:check`, `test`, `build`) |

## Configuração em Runtime

A aplicação lê `/environment.json` antes de renderizar o React, permitindo que uma única imagem Docker sirva qualquer ambiente:

```json
{
  "apiBaseUrl": "http://localhost:8080",
  "googleClientId": "CHANGE_ME_GOOGLE_CLIENT_ID"
}
```

Para o login com Google em desenvolvimento local (Google Identity Services em modo popup), cadastre `http://localhost:3000` e `http://localhost` em **Origens JavaScript autorizadas** no Google Cloud Console (e `https://<WEB_HOST>` em produção).

## Imagem Docker

```bash
web/docker/scripts/build.sh                                    # poente-web:<versão do package.json>
DOCKER_USERNAME=u DOCKER_TOKEN=t web/docker/scripts/push.sh <org>

# Preview local com Nginx montando environment.json.example
docker compose -f web/docker/docker-compose.yml up -d --build
```

## Documentação e Padrões

- **Regras do módulo:** [AGENTS.md](./AGENTS.md)
- **Guidelines de front-end:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
