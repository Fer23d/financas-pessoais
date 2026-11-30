import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createAppServer, localDatabase } from './local.mjs';
import { projection, salary } from './public/money.js';
import worker from './dist/server/index.js';

test('a conta só lê, modifica e exclui seus próprios registros', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('./drizzle/0000_financas.sql', import.meta.url), 'utf8'));
  const origin = 'https://clarofin.example';
  const transaction = { name:'Mercado', amount:19.90, category:'Alimentação', date:'2026-11-30', kind:'expense' };
  const salaryData = { gross:3000,deductions:0,dependents:0,benefits:[],payroll:true,date:'2026-11-30' };
  const investment = { name:'Reserva',product:'CDB',initial:1000,monthly:200,months:12,rate:8 };
  const request = (path, { user, method='GET', body, source=origin } = {}) => {
    const headers = new Headers({ origin: source, 'content-type':'application/json' });
    if (user) headers.set('oai-authenticated-user-id', user);
    return worker.fetch(new Request(origin+path, { method, headers, body:JSON.stringify(body) }), { DB:localDatabase(db) });
  };
  assert.equal((await request('/api/conta')).status, 401);
  assert.equal((await request('/api/movimento/mesmo-id', {user:'a',method:'PUT',body:transaction,source:'https://outro.example'})).status,403);
  for (const [path, body] of [
    ['/api/movimento/mesmo-id', transaction],
    ['/api/salario/config', salaryData],
    ['/api/investimento/mesmo-id', investment],
  ]) {
    assert.equal((await request(path,{user:'a',method:'PUT',body})).status,200);
    assert.equal((await request(path,{user:'b',method:'DELETE'})).status,200);
  }
  assert.equal((await (await request('/api/conta',{user:'a'})).json()).records.length,3);
  assert.deepEqual((await (await request('/api/conta',{user:'b'})).json()).records,[]);
  assert.equal((await request('/api/movimento/mesmo-id',{user:'b',method:'PUT',body:{...transaction,name:'Conta B'}})).status,200);
  const getRecords = async (user) => (await (await request('/api/conta',{user})).json()).records;
  assert.equal((await getRecords('a')).find((entry) => entry.type === 'movimento').name,'Mercado');
  assert.equal((await getRecords('b'))[0].name,'Conta B');
  db.close();
});
test('simulação de salário líquido e benefícios', () => {
  const result = salary({gross:6000,deductions:0,dependents:0,payroll:true,benefits:[{amount:250,benefit:true}]});
  assert.equal(result.inss, 641.51);
  assert.equal(result.irrf, 385.10);
  assert.equal(result.net, 4973.39);
  assert.equal(result.total, 5223.39);
  assert.equal(salary({gross:5000,deductions:0,dependents:0,payroll:true,benefits:[]}).irrf, 0);
});
test('projeção usa taxa anual efetiva e aporte no fim do mês', () => {
  assert.equal(projection({initial:1000,monthly:0,months:12,rate:8}).final, 1080);
  assert.equal(projection({initial:1000,monthly:0,months:12,rate:-12}).final, 880);
  assert.equal(projection({initial:1000,monthly:200,months:12,rate:0}).final, 3400);
});

test('cadastro, login e sessão funcionam pelo servidor HTTP com dados isolados', async (t) => {
  const db = new DatabaseSync(':memory:');
  const origin = 'http://localhost';
  const server = await createAppServer(db,origin);
  await new Promise((resolve) => server.listen(0,'127.0.0.1',resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  const url = 'http://127.0.0.1:'+server.address().port;
  const request = (path,{method='GET',body,cookie,extra={}}={}) => fetch(url+path,{
    method,body:JSON.stringify(body),
    headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...extra},
  });
  const account = {nome:'Conta A',email:'a@example.com',senha:'senha-de-teste-a'};
  const register = async (data) => {
    const response = await request('/api/auth/cadastro',{method:'POST',body:data});
    assert.equal(response.status,200);
    assert.match(response.headers.get('set-cookie'),/HttpOnly/);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const a = await register(account);
  const b = await register({nome:'Conta B',email:'b@example.com',senha:'senha-de-teste-b'});
  const input = {name:'Mercado',date:'2026-11-30',category:'Alimentação',kind:'expense',amount:25};
  assert.equal((await request('/api/movimento/despesa',{method:'PUT',cookie:a,body:input})).status,200);
  assert.equal((await (await request('/api/conta',{cookie:a})).json()).records.length,1);
  assert.deepEqual((await (await request('/api/conta',{cookie:b})).json()).records,[]);
  assert.equal((await request('/api/auth/sair',{method:'POST',cookie:a})).status,200);
  const ownerId = db.prepare('SELECT id FROM contas WHERE email = ?').get(account.email).id;
  assert.equal((await request('/api/conta',{cookie:a,extra:{'oai-authenticated-user-id':ownerId}})).status,401);
  const login = await request('/api/auth/entrar',{method:'POST',body:account});
  assert.equal(login.status,200);
  const nextToken = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await request('/api/conta',{cookie:nextToken})).json()).name,'Conta A');
});
