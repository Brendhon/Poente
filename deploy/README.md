# Afora — Deploy (Produção)

Configurações de implantação em produção do **Afora** com **Docker Compose** e borda **Traefik** — sem código de aplicação. As imagens são geradas pelos módulos [`../api`](../api/README.md) e [`../web`](../web/README.md) e consumidas aqui a partir do registry.

## Estrutura Planejada

```text
deploy/
├── README.md                 # Este guia
├── AGENTS.md                 # Regras de edição para agentes
├── docs/guidelines/          # Convenções detalhadas de implantação
├── scripts/                  # Scripts utilitários (ex.: geração/checagem de .env)
├── edge/                     # Infraestrutura de borda: Traefik (80/443, TLS) e rede afora_network
└── apps/
    ├── api/                  # Compose da API + PostgreSQL em rede interna isolada + environment.example
    └── web/                  # Compose do front-end + environment.example + environment.json.example
```

## Ordem de Subida

1. **Borda (`edge/`):** sobe o Traefik e cria a rede externa `afora_network`.
2. **API (`apps/api/`):** sobe o PostgreSQL (em rede interna privada do próprio compose) e a API conectada à `afora_network`.
3. **Front-end (`apps/web/`):** sobe o Nginx com o `environment.json` de produção montado em volume somente leitura.

## Convenções de Segurança e Operação

- **Segredos fora do Git:** nunca versionar `.env`, chaves privadas, certificados TLS ou `environment.json` de ambiente; manter sempre os modelos `*.example`.
- **Portas internas por padrão:** usar `expose:` nos serviços de aplicação; apenas o Traefik publica `80/tcp` e `443/tcp`.
- **Banco isolado:** o PostgreSQL fica restrito à rede interna do compose da API, inacessível diretamente pela borda ou por outros serviços.
- **Rotação de logs obrigatória:** todo serviço de todo compose declara o bloco `x-logging` (`driver: local`, `max-size: 10m`, `max-file: "5"`).
- **Tags fixas:** atualizar produção com versões explícitas (`docker compose pull && docker compose up -d`).

## Documentação Relacionada

- **Regras do módulo:** [AGENTS.md](./AGENTS.md)
- **Guidelines de deploy:** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Padrão de imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)
