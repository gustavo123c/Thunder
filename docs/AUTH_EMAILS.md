# E-mails de autenticação (código de 6 números)

O app não usa links nos e-mails de conta: tanto a confirmação do cadastro quanto a recuperação de
senha mandam um **código de 6 números** que a pessoa digita no app. Assim funciona no Expo Go, em
qualquer build e sem deep links.

| Fluxo               | Tela no app                                  | Chamada no Supabase                                              |
| ------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| Esqueci minha senha | `/forgot-password` (e-mail → código → senha) | `resetPasswordForEmail` → `verifyOtp('recovery')` → `updateUser` |
| Confirmar cadastro  | `/verify-email` (logo após criar a conta)    | `signUp` → `verifyOtp('signup')`; reenviar: `resend('signup')`   |

Localmente os modelos ficam em `supabase/templates/` e são ligados em `supabase/config.jsonc`.
Em produção eles são configurados no painel, como abaixo.

## Painel do Supabase (produção)

### 1. Modelo "Reset Password" (obrigatório para "Esqueci minha senha")

Authentication → Emails → **Reset Password**.

Assunto:

```
Seu código para criar uma senha nova
```

Corpo (HTML):

```html
<h2>Criar uma senha nova no Thunder</h2>
<p>Use este código no app para criar uma senha nova:</p>
<p style="font-size: 28px; font-weight: 700; letter-spacing: 6px">{{ .Token }}</p>
<p>
  O código vale por 1 hora. Se você não pediu para trocar a senha, ignore este e-mail: sua senha
  continua a mesma.
</p>
```

Sem `{{ .Token }}` o e-mail chega só com um link, que o app não abre.

### 2. Modelo "Confirm signup" (só se a confirmação de e-mail estiver ligada)

Authentication → Emails → **Confirm signup**.

Assunto:

```
Seu código de confirmação do Thunder
```

Corpo (HTML):

```html
<h2>Confirme seu e-mail no Thunder</h2>
<p>Use este código no app para confirmar sua conta:</p>
<p style="font-size: 28px; font-weight: 700; letter-spacing: 6px">{{ .Token }}</p>
<p>O código vale por 1 hora. Se você não criou uma conta no Thunder, ignore este e-mail.</p>
```

### 3. Tamanho e validade do código

Authentication → Providers → Email (ou Sign In / Providers → Email):

- **Email OTP Length**: `6` (o app espera 6 números).
- **Email OTP Expiration**: `3600` segundos (o texto diz "vale por 1 hora").

### 4. Confirmação de e-mail

Authentication → Providers → Email → **Confirm email**. Hoje está desligada em produção. O app
funciona dos dois jeitos: desligada, a conta entra direto nos Termos; ligada, abre a tela do código.
Antes de ligar, faça o passo 2 e o passo 6.

### 5. Site URL

Authentication → URL Configuration:

- **Site URL**: `thunder://` (não deixe `http://localhost:3000`: ele aparece em qualquer link que o
  Supabase gerar).
- **Redirect URLs**: `thunder://**`.

### 6. SMTP próprio (antes de abrir para o público)

O e-mail padrão do Supabase só entrega para membros do time do projeto e tem limite de poucos
e-mails por hora. Para os códigos chegarem a qualquer pessoa: Project Settings → Authentication →
**SMTP Settings** → ligar "Enable Custom SMTP" com um provedor (Resend, SendGrid, Amazon SES,
Postmark…), remetente `Thunder <nao-responda@seu-dominio>`. Depois ajuste
Authentication → Rate Limits → "Rate limit for sending emails".

## Mensagens no app

- Pedido de código: sempre "Se existir uma conta com esse e-mail, enviamos um código…" (não revela
  se o e-mail tem conta).
- Reenviar código: liberado 60 s depois do último envio (limite padrão do Supabase por e-mail).
- Código errado ou vencido: "Código incorreto ou vencido. Confira o e-mail ou peça um novo código."
