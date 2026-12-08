# Testes de ponta a ponta (Maestro)

Os fluxos ficam em `.maestro/` e rodam o app de verdade num emulador/simulador ou celular,
tocando na tela como uma pessoa.

| Fluxo                           | O que verifica                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `flows/01-login.yaml`           | Instalação limpa → login → Início                                                |
| `flows/02-workout-editor.yaml`  | Treino → criar treino a partir do modelo "Intervalado" → salvar em Meus treinos  |
| `flows/03-edit-plan.yaml`       | Plano → editar → arrastar uma sessão → mudar o dia → "Restaurar plano original"  |
| `flows/04-share-card.yaml`      | Histórico → corrida → card de compartilhamento → trocar o tema                   |
| `flows/05-forgot-password.yaml` | Login → "Esqueci minha senha" → e-mail → tela do código → código errado → voltar |

## Por que roda no computador e não no CI

Rodar no GitHub Actions exigiria, a cada push, compilar o app nativo (Android ~20 min), subir um
emulador e entrar com uma conta no Supabase de produção (os fluxos criam treinos e editam o
plano). Isso fica caro, lento e mexe em dados reais. Por isso o comando é local; dá para levar ao
CI depois com um projeto Supabase só de testes.

## Pré-requisitos

1. **Maestro**: `curl -fsSL "https://get.maestro.mobile.dev" | bash` (precisa de Java 17+).
2. **O app instalado** num emulador Android, simulador iOS ou celular conectado, a partir de um
   build `development` ou `preview` (o Expo Go não serve: o `appId` é `app.thunder.run`).
   - Android: `npx eas-cli@latest build --profile preview --platform android` e instale o APK
     no emulador (arraste o arquivo para a janela dele).
   - Com o build `development`, deixe `npx expo start` rodando.
3. **Uma conta só de testes** (não use a sua):
   - Termos aceitos e cadastro inicial concluído.
   - Um **plano gerado** ativo ("Gerar para a minha meta"; plano montado do zero não tem
     original para restaurar).
   - Pelo menos **uma corrida** no Histórico.

## Rodar

```bash
maestro test .maestro \
  -e THUNDER_EMAIL="teste@exemplo.com" \
  -e THUNDER_PASSWORD="senha-da-conta-de-teste"

# um fluxo só
maestro test .maestro/flows/03-edit-plan.yaml -e THUNDER_EMAIL=... -e THUNDER_PASSWORD=...
```

Nunca escreva o e-mail ou a senha nos arquivos do repositório.

- O fluxo 01 apaga os dados locais do app (`clearState`) para testar a instalação limpa.
- O fluxo 02 deixa um treino "E2E <horário>" em Meus treinos da conta de teste.

## Quando um fluxo falhar

- `maestro studio` abre um inspetor para ver a tela e os `testID`s.
- Os fluxos tocam nos elementos pelo `testID` (ex.: `sign-in-email`, `sign-in-forgot`, `forgot-code`, `create-workout`,
  `plan-edit-toggle`, `drag-0`, `session-move`, `plan-restore`, `run-card`, `share-run`,
  `share-card`). Ao mudar uma dessas telas, mantenha os `testID`s.
