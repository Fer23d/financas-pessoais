# Bolso

App em português para registrar receitas e despesas, consultar os gastos por dia, estimar salário líquido e benefícios, simular investimentos e comparar meses. Cada pessoa se cadastra com e-mail e senha e acessa seus próprios registros.

## Usar no navegador

Abra o [Bolso no GitHub Pages](https://fer23d.github.io/financas-pessoais/). O app é publicado automaticamente a partir da branch `main`.

Por padrão, os cadastros e lançamentos ficam no armazenamento local do navegador e não sincronizam entre dispositivos. O backup JSON pode ser exportado e importado manualmente. Uma sincronização opcional e criptografada no Google Drive está sendo preparada; para ativá-la, configure um OAuth Client ID conforme [GOOGLE_DRIVE_SETUP.md](./GOOGLE_DRIVE_SETUP.md). O Bolso não precisa manter um banco de dados central para essa opção.

## Rodar

Com Node.js 24 ou superior, execute na pasta do projeto.

```sh
npm start
```

Abra [o app local](http://127.0.0.1:4182/). Cada pessoa pode escolher **Criar uma conta**. A opção **Ver demonstração** abre dados fictícios que podem ser explorados sem cadastro.

O servidor local inclui SQLite em `financas.sqlite`, ignorado pelo Git. Aponte o navegador para o endereço impresso ao iniciar o servidor.

## Testes

```sh
npm test
```

## Configuração do servidor

O padrão é escutar apenas na própria máquina. Para permitir que pessoas em outros dispositivos acessem a mesma instalação, configure um proxy HTTPS, persista o banco e ajuste `FINANCAS_URL` para a origem HTTPS. Use `FINANCAS_HOST` e `FINANCAS_PORT` para definir o endereço e a porta em que o processo deve escutar.

O GitHub armazena o código. O app usa um servidor Node.js e SQLite para autenticação e persistência.

