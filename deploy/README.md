# Poente — Deploy (Produção)

Configurações de implantação em produção do **Poente** com **Docker Compose** e borda **Traefik** — sem código de aplicação. As imagens são geradas pelos módulos [`../api`](../api/README.md) e [`../web`](../web/README.md) e consumidas aqui com tags versionadas.

## Estrutura

```text
deploy/
├── README.md                 # Este guia
├── AGENTS.md                 # Regras de edição para agentes
├── docs/guidelines/          # Convenções detalhadas de implantação
├── scripts/
│   └── configure.sh          # Gera .env e environment.json a partir dos *.example
├── edge/
│   ├── docker-compose.yml    # Traefik v3 (80/443, TLS) criando a rede poente_network
│   ├── environment.example
│   └── traefik/              # certs/ (gitignored) + dynamic/tls.yml
└── apps/
    ├── api/                  # Compose da API + PostgreSQL em rede interna isolada + environment.example
    └── web/                  # Compose do front-end + environment.example + environment.json.example
```

## Preparação e Ordem de Subida

```bash
# 1. Gerar os arquivos .env e environment.json a partir dos modelos (sem sobrescrever existentes)
deploy/scripts/configure.sh

# 2. Preencher os domínios, certificados (edge/traefik/certs/{cert,key}.pem) e chaves (Google/Gemini/Places)

# 3. Subir na ordem (a borda cria a rede externa poente_network)
(cd deploy/edge && docker compose up -d)
(cd deploy/apps/api && docker compose up -d)
(cd deploy/apps/web && docker compose up -d)
```

## Convenções de Segurança e Operação

- **Segredos fora do Git:** nunca versionar `.env`, chaves privadas, certificados TLS ou `environment.json` de ambiente; manter sempre os modelos `*.example`.
- **Portas internas por padrão:** usar `expose:` nos serviços de aplicação; apenas o Traefik publica `80/tcp` e `443/tcp`.
- **Bloqueio de `/actuator` na borda:** router dedicado do Traefik restringe `/actuator` ao loopback, mantendo o healthcheck interno funcionando.
- **Banco isolado:** o PostgreSQL fica restrito à rede interna `poente-api-internal` do compose da API.
- **Rotação de logs obrigatória:** todo serviço declara `x-logging` (`driver: local`, `max-size: 10m`, `max-file: "5"`).
- **Tags fixas:** atualizar produção com versões explícitas (`docker compose pull && docker compose up -d`).

## Documentação Relacionada

- **Regras do módulo:** [AGENTS.md](./AGENTS.md)
- **Guidelines de deploy:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
