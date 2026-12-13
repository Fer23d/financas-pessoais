import { mkdir, readFile, writeFile } from 'node:fs/promises';
const assets = {};
for (const [route, file, type] of [
  ['/', 'index.html', 'text/html'],
  ['/app.js', 'app.js', 'text/javascript'],
  ['/money.js', 'money.js', 'text/javascript'],
  ['/style.css', 'style.css', 'text/css'],
  ['/favicon.svg', 'favicon.svg', 'image/svg+xml'],
  ['/drive-sync.js', 'drive-sync.js', 'text/javascript'],
  ['/drive-config.js', 'drive-config.js', 'text/javascript'],
  ['/termos.html', 'termos.html', 'text/html'],
]) {
  assets[route] = [await readFile(new URL('./public/' + file, import.meta.url), 'utf8'), type];
}
assets['/cover.png'] = [(await readFile(new URL('./public/cover.png', import.meta.url))).toString('base64'), 'image/png'];
const source = await readFile(new URL('./server/worker.js', import.meta.url), 'utf8');
await mkdir(new URL('./dist/server/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/server/index.js', import.meta.url), 'const assets = ' + JSON.stringify(assets) + ';\n' + source);
