# Finanças pessoais

App em português para registrar receitas e despesas, consultar os gastos por dia, estimar salário líquido e benefícios, simular investimentos e comparar meses. Cada pessoa se cadastra com e-mail e senha e acessa seus próprios registros.

## Rodar

Com Node.js 24 ou superior, execute na pasta do projeto.

```sh
npm start
```

Abra [o app local](http://127.0.0.1:4182/). Cada pessoa pode escolher **Criar uma conta**. A opção **Ver demonstração** abre dados fictícios que podem ser explorados sem cadastro.

O SQLite guarda os dados em `financas.sqlite`, ignorado pelo Git. Aponte o navegador para o endereço impresso ao iniciar o servidor.

## Testes

```sh
npm test
```

## Configuração do servidor

O padrão é escutar apenas na própria máquina. Para permitir que pessoas em outros dispositivos acessem a mesma instalação, configure um proxy HTTPS, persista o banco e ajuste `FINANCAS_URL` para a origem HTTPS. Use `FINANCAS_HOST` e `FINANCAS_PORT` para definir o endereço e a porta em que o processo deve escutar.

O GitHub armazena o código. O app usa um servidor Node.js e SQLite para autenticação e persistência.
