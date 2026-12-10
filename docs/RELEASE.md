# Publicação: builds, canais, updates e Sentry

> **Proposta.** Este fluxo ainda não substitui a regra de publicação do `CLAUDE.md`. Ele passa a
> valer quando o dono do projeto aprovar o texto novo da regra.

## Conceitos

- **Build** (`eas build`): o app instalável (APK/AAB/IPA), com o código nativo. Precisa de um
  build novo sempre que mudar algo nativo: biblioteca com código nativo, plugin no `app.json`,
  permissões, ícone, splash.
- **Update** (`eas update`): só o JavaScript e os assets. Chega aos builds já instalados sem
  passar pela loja.
- **Canal**: cada perfil de build do `eas.json` fica preso a um canal (`development`, `preview`,
  `production`). Um update publicado no canal `preview` só chega aos builds `preview`.
- **runtimeVersion (`fingerprint`)**: o `app.json` usa `"runtimeVersion": { "policy":
"fingerprint" }`. O EAS calcula um hash do projeto nativo; um update só é entregue aos builds
  com o mesmo hash. Assim um update que precisa de código nativo novo nunca chega a um build
  antigo (antes, ele abriria e quebraria). Se `eas update` avisar que não há build com aquele
  runtime, é sinal de que a mudança precisa de `eas build`.

## Uma vez: projeto e variáveis

1. `npx eas-cli@latest init` (grava `extra.eas.projectId` e `updates.url` no `app.json`; faça
   commit dessas linhas).
2. Variáveis de ambiente no EAS, para `preview` e `production` (veja também `docs/BUILD.md`):

   | Nome                     | Visibilidade | Para quê                                                       |
   | ------------------------ | ------------ | -------------------------------------------------------------- |
   | `EXPO_PUBLIC_SENTRY_DSN` | plaintext    | Liga o Sentry no app (a DSN é pública por natureza)            |
   | `SENTRY_ORG`             | plaintext    | Slug da organização no Sentry (upload de source maps)          |
   | `SENTRY_PROJECT`         | plaintext    | Slug do projeto no Sentry                                      |
   | `SENTRY_AUTH_TOKEN`      | **secret**   | Token com `project:releases` / `project:write`, só para upload |

   ```bash
   npx eas-cli@latest env:set --environment production --visibility plaintext \
     --name EXPO_PUBLIC_SENTRY_DSN --value "https://...@o0.ingest.sentry.io/0"
   npx eas-cli@latest env:set --environment production --visibility secret \
     --name SENTRY_AUTH_TOKEN --value "sntrys_..."
   ```

   No computador, para o upload depois de um `eas update`, coloque `SENTRY_ORG`,
   `SENTRY_PROJECT` e `SENTRY_AUTH_TOKEN` em `.env.sentry-build-plugin` na raiz do projeto (o git
   ignora esse arquivo) ou exporte as três no terminal.

Sem `EXPO_PUBLIC_SENTRY_DSN` o Sentry fica desligado. No Expo Go ele nunca liga.

## Fluxo proposto

### Mudança só de JavaScript (update)

1. **Preview primeiro**

   ```bash
   npx eas-cli@latest update --channel preview --environment preview --platform all \
     --message "<o que mudou>"
   npx sentry-expo-upload-sourcemaps dist     # source maps do update para o Sentry
   ```

   Abra o build `preview` no seu celular, feche e abra de novo o app (o update baixa no início e
   aplica na abertura seguinte) e teste.

2. **Produção para 10% dos usuários**, com exatamente o mesmo pacote testado no preview:

   ```bash
   npx eas-cli@latest update:republish --channel preview --destination-channel production \
     --rollout-percentage 10 --message "<o que mudou>"
   ```

   Os source maps já enviados no passo 1 valem também aqui (o pacote é o mesmo).

3. **Acompanhar** no Sentry por algumas horas (filtro `expo.updates.update_id` / canal
   `production`). Sem erro novo, aumentar:

   ```bash
   npx eas-cli@latest update:edit --rollout-percentage 50
   npx eas-cli@latest update:edit --rollout-percentage 100
   ```

4. **Se der problema**, desfazer o rollout (os usuários voltam ao update anterior):

   ```bash
   npx eas-cli@latest update:revert-update-rollout --channel production
   ```

### Mudança nativa (build)

```bash
npx eas-cli@latest build --profile preview --platform all      # testar
npx eas-cli@latest build --profile production --platform all   # lojas
```

Os builds `production` enviam os source maps nativos e do JS ao Sentry sozinhos (plugin
`@sentry/react-native` + `SENTRY_AUTH_TOKEN` no ambiente `production` do EAS).

## O que o Sentry recebe

- Crashes nativos, erros de JavaScript não tratados e promises rejeitadas sem `catch`.
- Versão do app, ID e canal do update do EAS (tags `expo.updates.*`), modelo e sistema do aparelho.
- Só o **ID anônimo** do usuário (o uuid da conta). Nunca nome, @usuário, e-mail, dores,
  questionário de saúde, dados do corpo, localização ou trajeto: `src/services/monitoring/scrub.ts`
  remove tudo isso antes do envio (testado em `src/services/monitoring/__tests__`).
- Sem gravação de tela, screenshots ou rastreamento de desempenho.

## Publicação automática (GitHub Actions)

`.github/workflows/eas-update.yml` publica a atualização (Android e iOS, branch `main` do EAS,
mensagem = título do último commit) sempre que a `main` recebe um push e o CI passa. Também dá para
rodar à mão em Actions → "Publish update (Expo)" → "Run workflow". Juntar na `main` = aprovar.

Configuração (uma vez), em GitHub → Settings → Secrets and variables → Actions → New repository secret:

| Secret                            | De onde vem                                          |
| --------------------------------- | ---------------------------------------------------- |
| `EXPO_TOKEN`                      | expo.dev → Account settings → Access tokens → Create |
| `EXPO_PUBLIC_SUPABASE_URL`        | o mesmo valor do seu `.env.local`                    |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`   | idem                                                 |
| `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` | idem                                                 |
| `EXPO_PUBLIC_SENTRY_DSN`          | idem (opcional)                                      |
| `EXPO_PUBLIC_FACEBOOK_APP_ID`     | idem (opcional)                                      |

Sem os obrigatórios a ação para antes de publicar (nada quebrado chega aos celulares).
