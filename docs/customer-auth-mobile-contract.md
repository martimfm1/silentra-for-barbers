# Contrato de autenticação mobile — Portal de cliente e fidelização

Este documento descreve o contrato HTTP implementado no backend para a app mobile. Usa sempre o Supabase Auth do cliente; nunca uses sessões próprias de fidelização como credencial principal.

## 1. Pedir código por email

POST /api/customer-portal/request-code

```json
{ "email": "cliente@example.com" }
```

A resposta é intencionalmente genérica (success: true) para não revelar se o email já tem conta. Respeita HTTP 429 e o header Retry-After. O código tem exatamente 6 dígitos e é um OTP Supabase Auth enviado por email.

## 2. Verificar OTP no mobile

POST /api/customer-portal/verify-code

```json
{
  "email": "cliente@example.com",
  "code": "123456",
  "clientPlatform": "mobile"
}
```

Resposta de sucesso:

```json
{
  "success": true,
  "email": "cliente@example.com",
  "mfaRequired": false,
  "session": {
    "accessToken": "<supabase-access-token>",
    "refreshToken": "<supabase-refresh-token>"
  }
}
```

Guarda os dois tokens numa store segura da plataforma (Keychain/Keystore ou equivalente), nunca em logs, analytics ou armazenamento de texto simples. Inicializa o cliente Supabase mobile com persistência e auto-refresh ativos e acompanha alterações de sessão/token; o refresh token pode rodar e tem de ser atualizado na store segura. Antes de cada pedido, obtém os tokens atuais do cliente Supabase, não reutilizes cópias antigas.

## 3. Concluir MFA/TOTP quando necessário

Se mfaRequired === true, a sessão OTP está em AAL1. Não chames as rotas privadas como se estivesse autenticada. Usa o Supabase SDK com a mesma sessão:

```ts
const { data: factors, error: factorsError } =
  await supabase.auth.mfa.listFactors();
if (factorsError) throw factorsError;

const factor = factors.totp.find((item) => item.status === 'verified');
if (!factor) throw new Error('No verified TOTP factor is available.');

const { data: challenge, error: challengeError } =
  await supabase.auth.mfa.challenge({ factorId: factor.id });
if (challengeError) throw challengeError;

const { error: verifyError } = await supabase.auth.mfa.verify({
  factorId: factor.id,
  challengeId: challenge.id,
  code: userEnteredTotpCode,
});
if (verifyError) throw verifyError;

// Read the latest rotated credentials after MFA verification.
const { data: sessionData, error: sessionError } =
  await supabase.auth.getSession();
if (sessionError || !sessionData.session)
  throw sessionError ?? new Error('Missing session.');
```

Após verificar TOTP, usa o Access Token e Refresh Token mais recentes. As rotas sensíveis devolvem HTTP 403 com code: "MFA_REQUIRED" enquanto a sessão não atingir AAL2. Não interpretes esse estado como logout nem voltes a pedir o OTP: apresenta o desafio TOTP e repete o pedido depois da verificação.

## 4. Headers para pedidos autenticados

As APIs mobile que usam identidade Supabase Auth esperam ambos os headers:

```http
Authorization: Bearer <current-access-token>
x-supabase-refresh-token: <current-refresh-token>
```

Exemplo para obter o estado da fidelização:

```http
GET /api/loyalty/me?slug=<barbershop-slug>
Authorization: Bearer <current-access-token>
x-supabase-refresh-token: <current-refresh-token>
```

Se o header Authorization existir mas estiver malformado, expirado ou sem refresh token, o servidor rejeita o pedido; não faz fallback para cookies ou sessões antigas.

## 5. Rotas de fidelização

Todas as rotas abaixo exigem os headers Auth indicados acima. O servidor resolve a identidade a partir de Supabase Auth e associa o membro apenas através de emails em customer_account_emails verificados.

| Operação                                | Endpoint                                                      | Body/query                           |
| --------------------------------------- | ------------------------------------------------------------- | ------------------------------------ |
| Estado, pontos, recompensas e histórico | GET /api/loyalty/me?slug=...                                  | query slug                           |
| Aderir ao programa                      | POST /api/loyalty/join                                        | { "slug": "..." }                    |
| Sair do programa                        | POST /api/loyalty/leave                                       | { "slug": "..." }                    |
| Resgatar recompensa                     | POST /api/loyalty/redeem                                      | { "slug": "...", "rewardId": "..." } |
| Recuperar voucher pendente              | GET /api/loyalty/redemption/recover?slug=...&redemptionId=... | query slug, redemptionId             |

A adesão é por identidade Auth, não por email livre enviado pelo cliente. Uma identidade só pode ter um programa ativo de cada vez. Um conflito de associação é devolvido como erro; nunca tentes resolver automaticamente mudando o email ou escolhendo um perfil arbitrariamente.

## 6. Token separado do Portal de marcações

Depois de o cliente estar autenticado (e em AAL2 quando tiver TOTP), pode criar uma sessão própria para consultar/gerir marcações:

POST /api/customer-portal/session

Envia os mesmos headers Supabase Auth. A resposta mobile inclui:

```json
{
  "success": true,
  "email": "cliente@example.com",
  "sessionToken": "<portal-session-token>",
  "expiresAt": "<ISO-8601>"
}
```

Este sessionToken é específico do Portal de marcações e pode ser usado nas APIs de marcações que aceitam Authorization: Bearer <sessionToken>. **Não** o uses nas APIs de fidelização; estas exigem o Access Token Supabase mais o Refresh Token. O sessionToken também não substitui nem renova a sessão Supabase.

## 7. Compatibilidade transitória

POST /api/loyalty/request-code e POST /api/loyalty/verify-code mantêm-se temporariamente para versões antigas da app.

**Ponte de compatibilidade limitada:**

- O endpoint `/api/loyalty/verify-code` só consulta se o email já pertence a Auth depois de consumir um OTP válido, para não permitir enumeração. Para emails migrados devolve HTTP 403 `CUSTOMER_AUTH_REQUIRED` e não cria uma adesão nem sessão legacy.
- Uma cookie `silentra_loyalty_session` só pode autorizar clientes cujo email não exista em `auth.users`, `customer_account_emails`, nem esteja ligado a um perfil CRM/membro de fidelização através de `auth_user_id`.
- Esta exceção é apenas para clientes que nunca criaram identidade Supabase Auth. O servidor verifica a condição na base de dados em cada pedido sensível; não confia no facto de o dispositivo não ter sessão Auth.
- Se existir qualquer identidade Auth para o email atual ou histórico, a cookie antiga é recusada e o cliente tem de autenticar com Supabase Auth. Quando TOTP está ativo, é obrigatório atingir AAL2.
- Um header `Authorization` explícito, mesmo malformado/expirado, nunca faz fallback para a cookie antiga.
- A adesão feita através do OTP antigo continua limitada ao mesmo programa já criado pelo endpoint antigo; o endpoint Auth-backed é necessário para novas associações/alterações de identidade.

Não uses as rotas OTP antigas como login principal em novas versões. Depois de a versão mobile com Supabase Auth estar publicada e validada, removemos a ponte legacy numa alteração separada.

## 8. Regras para a app

- Nunca incluir Access Token, Refresh Token, OTP ou TOTP em logs, crash reports, analytics ou URLs.
- Usar HTTPS e não guardar tokens em preferências simples.
- Em MFA_REQUIRED, pedir TOTP e voltar a tentar com a sessão atualizada.
- Tratar 401 como sessão inválida/expirada e refrescar usando o SDK Supabase; voltar a autenticar apenas se o refresh falhar.
- Tratar 403/identity conflict como ausência de permissão ou conflito de identidade, sem fallback para sessões próprias antigas.
- Não confiar em estados de fidelização guardados localmente: voltar a obter o estado do servidor depois do login, refresh, adesão, saída e resgate.
