# StreamTube — Backend (API)

API Nest.js (TypeScript) do StreamTube. Este módulo cobre a **Fase 02 — Cadastro, Login e Gerenciamento de Conta** (somente backend).

## Requisitos

- Node.js 23+ (a imagem do `Dockerfile.dev` usa Node 25)
- Docker e Docker Compose (PostgreSQL 17 e Mailpit)

## Primeiros passos

```bash
cp .env.example .env          # ajuste JWT_ACCESS_SECRET para um valor aleatório
docker compose up -d db mailpit
npm ci
npm run migration:run         # cria as tabelas
npm run start:dev             # API em http://localhost:3000/api
```

Os e-mails transacionais são enviados ao Mailpit: caixa de entrada em <http://localhost:8025>.

Para rodar a API dentro do compose, use `docker compose up -d` e execute os comandos no container `nestjs-api` (`DB_HOST` e `SMTP_HOST` já são sobrescritos para `db` e `mailpit`).

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm run start:dev` | Servidor com watch |
| `npm run build` | Compila para `dist/` |
| `npm test` | Testes unitários (`src/**/*.spec.ts`), sem banco |
| `npm run test:e2e` | Testes e2e com a aplicação completa; persistência em memória, sem banco |
| `npm run test:int` | Testes de integração dos repositórios TypeORM contra PostgreSQL real |
| `npm run lint` | ESLint |
| `npm run migration:generate -- src/database/migrations/Nome` | Gera migration a partir das entidades |
| `npm run migration:run` / `migration:revert` | Aplica / reverte migrations |

### Testes de integração

Usam um banco **dedicado a testes**, configurado por `INT_DB_*`. O nome do banco precisa conter `test`, para que os testes (que truncam tabelas) nunca rodem sobre o banco de desenvolvimento:

```bash
INT_DB_HOST=localhost INT_DB_PORT=5432 INT_DB_USERNAME=streamtube \
INT_DB_PASSWORD=streamtube INT_DB_NAME=streamtube_test npm run test:int
```

## Endpoints (`/api/auth`)

| Método | Rota | Descrição | Status |
| --- | --- | --- | --- |
| POST | `/register` | Cria conta (inativa) e canal; envia link de confirmação | 201 |
| POST | `/confirm-email` | Confirma a conta com o token do e-mail | 200 |
| POST | `/resend-confirmation` | Reenvia o link de confirmação | 202 |
| POST | `/login` | Retorna `accessToken` e grava `refresh_token` em cookie | 200 |
| POST | `/refresh` | Rotaciona o refresh token e emite novo access token | 200 |
| POST | `/logout` | Revoga a sessão atual e limpa o cookie | 204 |
| POST | `/forgot-password` | Envia link de redefinição (resposta genérica) | 202 |
| POST | `/reset-password` | Define nova senha e encerra todas as sessões | 200 |
| GET | `/me` | Perfil e canal do usuário autenticado (`Authorization: Bearer`) | 200 |

Erros de regra de negócio seguem o formato `{ statusCode, code, message }`. Códigos: `EMAIL_ALREADY_REGISTERED` (409), `EMAIL_NOT_CONFIRMED` (403), `INVALID_CREDENTIALS` (401), `INVALID_ACTION_TOKEN` (400), `INVALID_REFRESH_TOKEN` (401). Limites de requisição por IP retornam 429.

## Decisões de segurança

- **Access token** JWT HS256 de 15 minutos, sem estado no servidor. Algoritmo fixado na verificação.
- **Refresh token** opaco de 32 bytes, em cookie `httpOnly`, `SameSite=Strict`, `Path=/api/auth` (`Secure` em produção). Só o SHA-256 é persistido.
- **Rotação com detecção de reuso**: cada refresh revoga o anterior; reapresentar um token já revogado revoga toda a família de sessões.
- **Senhas** com argon2id (OWASP) e regra mínima de 8 caracteres com letra e número.
- **Tokens de e-mail** (confirmação: 24 h; redefinição: 60 min) são de uso único, invalidados ao emitir um novo e guardados como hash.
- **Sem enumeração de contas**: `forgot-password` e `resend-confirmation` respondem igual para e-mails existentes ou não. O login gasta o mesmo tempo com ou sem usuário.
- **Trade-off conhecido**: o cadastro retorna 409 para e-mail existente, como definido no plano da fase. Isso revela se um e-mail está cadastrado.

## Configuração

Variáveis validadas na inicialização (`src/config/env.validation.ts`); a aplicação não sobe com configuração inválida. Veja `.env.example`.

## Estrutura

```
src/
  auth/        controller, serviços de sessão/cadastro/recuperação, JWT, tokens e DTOs
  users/       entidade e repositório de usuários
  channels/    canal (nome derivado do prefixo do e-mail) e política de nomes
  mail/        porta de e-mail e adaptador SMTP
  database/    DataSource, entidades, migrations
  common/      relógio, erros de domínio, filtro, segurança de tokens
test/
  auth/        e2e (aplicação completa, repositórios em memória)
  integration/ repositórios TypeORM contra PostgreSQL
  support/     fakes, repositórios em memória, fábrica de app de teste
```
