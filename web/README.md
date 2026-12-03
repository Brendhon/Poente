<p align="center">
  <img src="./public/logo.svg" alt="Logo do Poente" width="80" />
</p>

<h1 align="center">Poente — Web</h1>

<p align="center">
  Front-end do <strong>Poente</strong>: um PWA em pt-BR para planejar viagens e conversar com o Atlas, o assistente de IA.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" />
  <img alt="Vitest" src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" />
</p>

<p align="center">
  <a href="#-sobre">Sobre</a> •
  <a href="#-tecnologias">Tecnologias</a> •
  <a href="#-como-executar">Como executar</a> •
  <a href="#-variáveis-de-ambiente">Variáveis</a> •
  <a href="#-docker">Docker</a> •
  <a href="#-documentação">Documentação</a>
</p>

---

## 🌅 Sobre

Interface do usuário para organizar viagens, montar roteiros agrupados por dia, buscar lugares, acompanhar custos e conversar com o **Atlas** em tempo real (streaming via Server-Sent Events). Consome a API em [`../api`](../api/README.md), cujo endereço é definido em build pelas variáveis `VITE_*`.

Destaques:

- 🌙 Design system próprio, escuro e mobile-first, com tokens de cor e tipografia.
- 💬 Chat do Atlas com respostas em Markdown, cartões de proposta e perguntas estruturadas.
- 📱 PWA instalável (manifest e ícones em `public/`).
- 🧩 Organização por features (`auth`, `profile`, `trips`, `assistant`) sobre uma camada `shared`.

---

## 🚀 Tecnologias

| Camada | Ferramentas |
| :--- | :--- |
| Base | [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vitejs.dev/) |
| UI | [Tailwind CSS](https://tailwindcss.com/), [Radix UI](https://www.radix-ui.com/), [Lucide](https://lucide.dev/), fontes Lora e Plus Jakarta Sans |
| Dados e rotas | [TanStack Query](https://tanstack.com/query), [Axios](https://axios-http.com/), [React Router](https://reactrouter.com/) |
| Formulários e validação | [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/) |
| Conteúdo do Atlas | [React Markdown](https://github.com/remarkjs/react-markdown) + remark-gfm |
| Datas | [date-fns](https://date-fns.org/) |
| Qualidade | [Vitest](https://vitest.dev/), [Testing Library](https://testing-library.com/), ESLint, Prettier |

---

## 💻 Como Executar

> Para subir o projeto inteiro (banco + API + Web) de uma vez, use `pnpm dev` na raiz — veja o [README principal](../README.md#-como-executar).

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
| `pnpm preview` | Serve o bundle de `dist/` localmente |
| `pnpm type-check` / `pnpm lint` / `pnpm format:check` / `pnpm test` | Etapas individuais de validação |
| `pnpm gate` | Validação completa (`type-check`, `lint`, `format:check`, `test`, `build`) |

---

## 🔑 Variáveis de Ambiente

As variáveis são lidas pelo Vite em dev/build (via `web/.env.local` ou build args no Docker) e validadas com Zod no `vite.config.ts` — qualquer variável ausente ou inválida **falha o build**.

| Variável | Exemplo (dev) | Descrição |
| :--- | :--- | :--- |
| `VITE_APP_URL` | `http://localhost:3000` | URL pública do front-end (usada em Open Graph e metadados estáticos) |
| `VITE_API_BASE_URL` | `http://localhost:8080` | URL base da API |
| `VITE_GOOGLE_CLIENT_ID` | `CHANGE_ME_GOOGLE_CLIENT_ID` | Client ID público do Google Identity Services |

Para o login com Google em desenvolvimento (Google Identity Services em modo popup), cadastre `http://localhost:3000` e `http://localhost` em **Origens JavaScript autorizadas** no Google Cloud Console (e `https://<WEB_HOST>` em produção).

---

## 🐳 Docker

A imagem é construída **por ambiente**, com os valores `VITE_*` embutidos no bundle e servida por Nginx:

```bash
VITE_APP_URL=https://poente.example.com VITE_API_BASE_URL=https://api.example.com VITE_GOOGLE_CLIENT_ID=... web/docker/scripts/build.sh
DOCKER_USERNAME=u DOCKER_TOKEN=t web/docker/scripts/push.sh <org>

# Preview local com Nginx (usa defaults locais se VITE_* não forem passados)
docker compose -f web/docker/docker-compose.yml up -d --build
```

---

## 📚 Documentação

- **Regras do módulo (agentes):** [AGENTS.md](./AGENTS.md)
- **Guidelines de front-end:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Design system:** [docs/design-system/MASTER.md](./docs/design-system/MASTER.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
