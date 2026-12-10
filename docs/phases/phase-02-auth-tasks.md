# Fase 02 — Acompanhamento de tarefas

Plano: [phase-02-auth.md](phase-02-auth.md) · Branch: `feature/phase-02-auth`

Legenda: `[ ]` pendente · `[~]` em andamento · `[x]` concluído (código + testes do SI passando)

## Step Implementations

- [x] SI-02.1 — Contrato de erros e setup HTTP global
- [x] SI-02.2 — Infraestrutura de e-mail transacional
- [x] SI-02.3 — Entidade User e UsersService
- [x] SI-02.4 — Entidade Channel e geração de handle
- [x] SI-02.5 — Hash de senha e tokens de ação por e-mail
- [x] SI-02.6 — Access tokens JWT e guard de autenticação
- [x] SI-02.7 — Rotação de refresh tokens
- [x] SI-02.8 — Cadastro (`POST /auth/register`)
- [x] SI-02.9 — Confirmação de e-mail e reenvio
- [x] SI-02.10 — Login, refresh e logout
- [x] SI-02.11 — `GET /users/me`
- [x] SI-02.12 — Recuperação de senha
- [x] SI-02.13 — Rate limiting em `/auth/*`
- [x] SI-02.14 — Job de limpeza de tokens expirados
- [x] SI-02.15 — Alinhamento da documentação

## Verificação final (Definition of Done)

- [x] `npm test -- --runInBand`
- [x] `npm run test:e2e`
- [x] `npx tsc --noEmit`
- [x] `npm run lint`
- [x] `npm run build`
- [x] Smoke manual: registrar → token no Mailpit → confirmar → login → `GET /users/me`
