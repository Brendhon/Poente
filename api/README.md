# Afora — API (Back-end)

API back-end do **Afora**, construída em **Java** e **Spring Boot** como monolito modular com bounded contexts hexagonais e persistência em **PostgreSQL**.

## Responsabilidade

Fornecer regras de negócio, autenticação, autorização por propriedade de recurso e persistência de dados para o front-end em [`../web`](../web/README.md) e futuras integrações.

## Documentação e Padrões

- **Regras do módulo:** [AGENTS.md](./AGENTS.md)
- **Convenções e DoD de isolamento por usuário:** [docs/CONVENTIONS.md](./docs/CONVENTIONS.md)
- **Guidelines de back-end (arquitetura, persistência, segurança, API e gate):** [docs/guidelines/README.md](./docs/guidelines/README.md)
- **Notas de design:** [docs/design-notes/README.md](./docs/design-notes/README.md)
- **Imagens Docker:** [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md)

## Como Executar

*Os comandos de subida do PostgreSQL local, testes e execução da API serão adicionados após a inicialização do projeto Maven em `api/`.*
