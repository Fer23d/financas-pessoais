import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import worker from './dist/server/index.js';

export function localDatabase(database) {
  return { prepare: (sql) => ({ bind: (...args) => ({
    all: async () => ({ results: database.prepare(sql).all(...args) }),
    run: async () => database.prepare(sql).run(...args),
  }) }) };
}

const hashPassword = promisify(scrypt);
const hashToken = (value) => createHash('sha256').update(value).digest('hex');
const sessionLife = 60 * 60 * 24 * 14;
const cookieName = 'financas_session';
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { 'cache-control':'no-store', ...headers },
});

export async function createAppServer(db, origin) {
  const schema = await readFile(new URL('./drizzle/0000_financas.sql', import.meta.url), 'utf8');
  db.exec(schema.replace('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS'));
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS contas (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      nome TEXT NOT NULL,
      salt TEXT NOT NULL,
      senha TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessoes (
      token TEXT PRIMARY KEY,
      conta TEXT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
      expira INTEGER NOT NULL
    );
  `);
  const cookies = (value, maxAge) => [
    cookieName + '=' + value, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=' + maxAge,
    ...(origin.startsWith('https:') ? ['Secure'] : []),
  ].join('; ');
  const attempts = new Map();
  const database = localDatabase(db);

  async function route(request, ip) {
    const pathname = new URL(request.url).pathname;
    const token = request.headers.get('cookie')?.match(/(?:^|;\s*)financas_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    const now = Math.floor(Date.now() / 1000);
    if (pathname.startsWith('/api/auth/')) {
      if (request.method !== 'POST' || request.headers.get('origin') !== origin) {
        return json({ error:'Solicitação inválida.' },403);
      }
      if (pathname === '/api/auth/sair') {
        if (token) db.prepare('DELETE FROM sessoes WHERE token = ?').run(hashToken(token));
        return json({ ok:true },200,{'set-cookie':cookies('',0)});
      }
      if (!['/api/auth/entrar','/api/auth/cadastro'].includes(pathname)) return json({error:'Página não encontrada.'},404);
      const previous = attempts.get(ip);
      if (!previous || previous.until <= now) {
        if (attempts.size >= 10000) {
          for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
          if (attempts.size >= 10000) return json({error:'Tente novamente em alguns minutos.'},429);
        }
        attempts.set(ip,{ count:0,until:now+60 });
      }
      const bucket = attempts.get(ip);
      if (++bucket.count > 12) return json({error:'Aguarde um minuto antes de tentar novamente.'},429);
      const input = await request.json().catch(() => null);
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
      const name = typeof input?.nome === 'string' ? input.nome.trim() : '';
      const password = input?.senha;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
        || typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return json({error:'Confira o e-mail e use uma senha de 8 a 128 caracteres.'},400);
      }
      let account = db.prepare('SELECT * FROM contas WHERE email = ?').get(email);
      if (pathname === '/api/auth/cadastro') {
        if (!name || name.length > 80) return json({error:'Informe um nome de até 80 caracteres.'},400);
        if (account) return json({error:'Este e-mail já está cadastrado.'},409);
        const id = randomUUID();
        const salt = randomBytes(16).toString('hex');
        const passwordHash = (await hashPassword(password,salt,64)).toString('hex');
        const result = db.prepare('INSERT INTO contas VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING')
          .run(id,email,name,salt,passwordHash);
        if (!result.changes) return json({error:'Este e-mail já está cadastrado.'},409);
        account = {id,email,nome:name};
      } else {
        const candidate = await hashPassword(password,account?.salt || '0'.repeat(32),64);
        const expected = Buffer.from(account?.senha || '0'.repeat(128),'hex');
        if (!timingSafeEqual(candidate,expected) || !account) return json({error:'E-mail ou senha inválidos.'},401);
      }
      db.prepare('DELETE FROM sessoes WHERE expira <= ?').run(now);
      if (token) db.prepare('DELETE FROM sessoes WHERE token = ?').run(hashToken(token));
      const session = randomBytes(32).toString('hex');
      db.prepare('INSERT INTO sessoes VALUES (?, ?, ?)').run(hashToken(session),account.id,now+sessionLife);
      return json({ ok:true },200,{'set-cookie':cookies(session,sessionLife)});
    }

    const owner = token && db.prepare(
      'SELECT contas.id, contas.nome FROM sessoes JOIN contas ON sessoes.conta = contas.id WHERE token = ? AND expira > ?',
    ).get(hashToken(token),now);
    const headers = new Headers(request.headers);
    headers.delete('oai-authenticated-user-id');
    headers.delete('oai-authenticated-user-email');
    headers.delete('oai-authenticated-user-full-name');
    headers.delete('oai-authenticated-user-full-name-encoding');
    if (owner) {
      headers.set('oai-authenticated-user-id',owner.id);
      headers.set('oai-authenticated-user-full-name',encodeURIComponent(owner.nome));
      headers.set('oai-authenticated-user-full-name-encoding','percent-encoded-utf-8');
    }
    return worker.fetch(new Request(request,{headers}),{DB:database});
  }

  return createServer(async (req,res) => {
    try {
      const url = new URL(origin);
      const target = new URL(req.url,url);
      if (target.origin !== url.origin) { res.writeHead(400).end(); return; }
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size <= 24000) chunks.push(chunk);
      }
      if (size > 24000) { res.writeHead(413).end(); return; }
      const response = await route(new Request(target,{
        method:req.method,headers:new Headers(req.headers),body:chunks.length?Buffer.concat(chunks):undefined,
      }),req.socket.remoteAddress || '');
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error('Falha ao processar solicitação:',error.message);
      if (!res.headersSent) res.writeHead(500,{'cache-control':'no-store'});
      res.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = new DatabaseSync(fileURLToPath(new URL('./financas.sqlite',import.meta.url)));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const port = Number(process.env.FINANCAS_PORT || 4182);
  const host = process.env.FINANCAS_HOST || '127.0.0.1';
  const origin = new URL(process.env.FINANCAS_URL || 'http://127.0.0.1:' + port).origin;
  const server = await createAppServer(db,origin);
  server.listen(port,host,() => console.log('Abra ' + origin));
}
