const headers = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
};
const json = (data, status = 200) => Response.json(data, { status, headers });
const string = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit;
const number = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const money = (value) => number(value, 0, 100_000_000);
const types = ['CLIC', 'CDI', 'Tesouro Direto', 'CDB', 'Porquinho', 'Ações'];

function validate(type, data) {
  if (!data || typeof data !== 'object') return null;
  if (type === 'movimento') {
    const { name, amount, date, category, kind } = data;
    if (!string(name, 100) || !string(category, 50) || !validDate(date) || !money(amount) || amount < .01
      || !['income', 'expense'].includes(kind)) return null;
    return { name: name.trim(), amount: Math.round(amount * 100) / 100, date, category: category.trim(), kind };
  }
  if (type === 'salario') {
    const { gross, deductions, dependents, benefits, payroll, employment, date } = data;
    if (!money(gross) || !money(deductions) || !Number.isInteger(dependents) || !number(dependents, 0, 99)
      || !Array.isArray(benefits) || benefits.length > 30 || typeof payroll !== 'boolean'
      || (employment !== undefined && !['clt','autonomo'].includes(employment)) || !validDate(date)) return null;
    if (benefits.some((item) => !item || !string(item.name, 80) || !money(item.amount) || typeof item.benefit !== 'boolean')) return null;
    return { gross, deductions, dependents, payroll:employment === 'autonomo' ? false : payroll, employment:employment || 'clt', date, benefits: benefits.map(({name, amount, benefit}) => ({ name: name.trim(), amount, benefit })) };
  }
  if (type === 'investimento') {
    const { name, product, initial, monthly, months, rate, taxMode } = data;
    if (!string(name, 100) || !types.includes(product) || !money(initial) || !money(monthly)
      || !Number.isInteger(months) || !number(months, 1, 600) || !number(rate, -99.99, 100)
      || (taxMode !== undefined && !['bruta','liquida'].includes(taxMode))) return null;
    return { name: name.trim(), product, initial, monthly, months, rate, taxMode:taxMode || 'bruta' };
  }
  return null;
}

async function accountApi(request, env, url) {
  const owner = request.headers.get('oai-authenticated-user-id');
  if (!owner) return json({ error: 'Entre para acessar suas finanças.' }, 401);
  if (url.pathname === '/api/conta' && request.method === 'GET') {
    const email = request.headers.get('oai-authenticated-user-email') || '';
    const fullName = request.headers.get('oai-authenticated-user-full-name') || '';
    let name = fullName;
    if (request.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
      try { name = decodeURIComponent(fullName); } catch { name = ''; }
    }
    const query = await env.DB.prepare('SELECT tipo, id, dados FROM registros WHERE proprietario = ?').bind(owner).all();
    const records = query.results.map(({tipo, id, dados}) => ({ ...JSON.parse(dados), type: tipo, id }));
    return json({ name: name || email.split('@')[0] || 'Minha conta', records });
  }
  const match = url.pathname.match(/^\/api\/(movimento|salario|investimento)\/([a-zA-Z0-9-]{1,64})$/);
  if (!match) return json({ error: 'Página não encontrada.' }, 404);
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Origem inválida.' }, 403);
  const [, type, id] = match;
  if (type === 'salario' && id !== 'config') return json({ error: 'Código inválido.' }, 400);
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM registros WHERE proprietario = ? AND tipo = ? AND id = ?').bind(owner, type, id).run();
    return json({ ok: true });
  }
  if (request.method !== 'PUT') return json({ error: 'Método inválido.' }, 405);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Envie dados em JSON.' }, 415);
  const raw = await request.text();
  if (raw.length > 20000) return json({ error: 'Os dados excedem o limite.' }, 413);
  let data;
  try { data = validate(type, JSON.parse(raw)); } catch { data = null; }
  if (!data) return json({ error: 'Confira os dados informados.' }, 400);
  await env.DB.prepare('INSERT INTO registros (proprietario, tipo, id, dados) VALUES (?, ?, ?, ?) ON CONFLICT(proprietario,tipo,id) DO UPDATE SET dados = excluded.dados')
    .bind(owner, type, id, JSON.stringify(data)).run();
  return json({ ...data, type, id });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await accountApi(request, env, url); }
      catch (error) {
        console.error('Falha no banco de dados', error.message);
        return json({error: 'Não foi possível acessar os dados. Tente novamente.'}, 503);
      }
    }
    const asset = assets[url.pathname];
    if (!asset) return new Response('Página não encontrada', { status: 404, headers });
    const body=asset[1]==='image/png'?Uint8Array.from(atob(asset[0]),(character)=>character.charCodeAt(0)):asset[0];
    return new Response(body, { headers: {
      ...headers,
      'content-type': asset[1] + (asset[1]==='image/png'?'':'; charset=utf-8'),
      'content-security-policy': "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; connect-src 'self' https://www.googleapis.com; frame-src https://accounts.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; base-uri 'none'; form-action 'self'",
    }});
  },
};
