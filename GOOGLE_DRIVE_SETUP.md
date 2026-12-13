# Ativar sincronização criptografada pelo Google Drive

A sincronização não usa um banco de dados do Bolso. O navegador criptografa um arquivo antes de enviá-lo à pasta privada `appDataFolder` da conta Google da pessoa. O app pede somente o escopo `drive.appdata`; não deve ser configurado com uma chave secreta de servidor nem com acesso amplo ao Drive.

## Configuração única do projeto

1. No Google Cloud Console, crie ou selecione um projeto e ative a **Google Drive API**.
2. Configure a tela de consentimento OAuth com o nome Bolso, o endereço da Política de Privacidade publicada e o público pretendido. Enquanto o app estiver em modo de teste, inclua as contas que poderão testar. O login Google solicita `openid`, `email` e `profile`; a sincronização pede `drive.appdata` separadamente quando a pessoa a inicia.
3. Crie uma credencial **OAuth client ID** do tipo **Web application**.
4. Adicione estas origens JavaScript autorizadas:
   - `https://fer23d.github.io`
   - `http://127.0.0.1:4193` para o servidor local iniciado nesta configuração.
5. Copie somente o **Client ID** público para `GOOGLE_CLIENT_ID` em `public/drive-config.js`.
6. Não crie nem publique um client secret: o app é cliente público executado no navegador.

O ID OAuth habilita o botão **Continuar com Google**. O login recebe o e-mail verificado e o nome de perfil do Google somente para identificar a conta local; os dados financeiros continuam no armazenamento local. A sincronização com Drive tem uma chave de ativação separada (`GOOGLE_DRIVE_SYNC_ENABLED`) em `public/drive-config.js`. Ela pode ser ativada depois que a Google Drive API estiver habilitada e o escopo `drive.appdata` estiver declarado em **Acesso a dados**.

## Uso por uma pessoa

Em cada dispositivo, entre na mesma conta local do Bolso, abra **Editar perfil → Configurar Google Drive**, conecte a mesma conta Google e use a mesma frase secreta (mínimo 12 caracteres). O arquivo remoto é separado por conta local do Bolso. **Enviar deste aparelho** substitui o arquivo remoto dessa conta; **Baixar do Drive** substitui os dados locais após confirmação. O app não mescla os dois conjuntos automaticamente. A frase secreta não é salva e não pode ser recuperada pelo Bolso.
