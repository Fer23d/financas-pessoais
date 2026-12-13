import { copyFile, mkdir } from 'node:fs/promises';

const output = new URL('./dist/pages/', import.meta.url);
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'app.js', 'money.js', 'style.css', 'cover.png', 'favicon.svg', 'drive-sync.js', 'drive-config.js', 'termos.html']) {
  await copyFile(new URL('./public/' + file, import.meta.url), new URL(file, output));
}
