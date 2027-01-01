# Desenvolvimento

## Requisitos

- Node.js 22
- pnpm 12.10.1
- Supabase
- Stripe para billing
- Resend para email
- Docker Desktop quando necessário para Supabase CLI

## Instalação

```bash
pnpm install
```

Cria `.env.local` a partir de [.env.example](../.env.example). Nunca coloques secrets reais no Git.

## Scripts

### Desenvolvimento

```bash
pnpm dev
```

### Build

```bash
pnpm build
pnpm start
```

### Tipos e lint

```bash
pnpm typecheck
pnpm lint
```

### QA

```bash
pnpm qa
```

QA individual:

```bash
pnpm qa:api
pnpm qa:plans
pnpm qa:security
pnpm qa:deps
pnpm qa:copy
pnpm qa:product
pnpm qa:manual-payments
pnpm format:check
```

Smoke test:

```bash
pnpm start
pnpm qa:smoke
```

## Workflow

1. Criar branch a partir de `main`.
2. Implementar a alteração.
3. Executar typecheck e lint.
4. Executar QA relevante.
5. Executar `pnpm qa`.
6. Rever alterações sensíveis.
7. Abrir PR com descrição do impacto.

## Migrations

As migrations ficam em `supabase/migrations`. Nunca reescrevas uma migration já aplicada em produção; cria uma nova migration.

Antes de alterações destrutivas confirma migration history, RLS/policies e dependências.

## Segurança durante desenvolvimento

Não imprimir tokens, colocar service-role keys em código client, criar `NEXT_PUBLIC_*` para secrets, confiar em IDs enviados pelo browser, desativar RLS para contornar problemas ou ignorar falhas de auditoria.

## Cache das páginas públicas

Em produção na Vercel, `proxy.ts` serve as páginas listadas em `lib/public-page-cache.ts` a partir de uma cópia guardada durante uma hora. Só a recebe quem não tem sessão, idioma inglês ou cookies opcionais aceites; qualquer cookie desconhecido leva à versão normal.

- Cada script inline da cópia é autorizado na CSP pelo hash do seu conteúdo.
- O modo de manutenção é verificado antes da cache.
- Um novo deployment começa com a cache vazia.
- `SILENTRA_PUBLIC_PAGE_CACHE=0` desliga a cache e `1` liga-a fora de produção. Em testes locais define também `SILENTRA_PUBLIC_PAGE_ORIGIN`.
- Só acrescentes uma página se o HTML do servidor for igual para todos os visitantes.
