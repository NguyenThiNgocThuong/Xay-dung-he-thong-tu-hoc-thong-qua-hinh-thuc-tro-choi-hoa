// Dựng lại video quảng cáo mẫu cho trang Nhận xu (client/public/ads/demo-*.webm).
// Cách chạy (ở thư mục gốc): node scripts/demo-ads/make.mjs [thư mục ra]
// Mở Chrome headless qua DevTools, chạy adgen.js trong trang rồi ghi file.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.argv[2] || join(here, '../../client/public/ads'));
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9334;
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1300,900', `--user-data-dir=${join(tmpdir(), 'sg-demo-ads')}`, 'about:blank']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let tabs;
for (let i = 0; i < 40; i++) {
  try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.length) break; } catch {}
  await sleep(250);
}
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending[m.id]) pending[m.id](m); };
const send = (method, params = {}) => new Promise((r) => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });

const appName = JSON.parse(readFileSync(join(here, '../../brand.json'), 'utf8')).name;
const script = `var APP_NAME = ${JSON.stringify(appName)};` + readFileSync(join(here, 'adgen.js'), 'utf8');
for (const kind of ['books', 'stationery']) {
  // returnByValue để nhận chuỗi base64 thay vì tham chiếu đối tượng
  const r = await send('Runtime.evaluate', { expression: `${script}; makeAd(${JSON.stringify(kind)})`, awaitPromise: true, returnByValue: true, timeout: 60000 });
  if (r.result.exceptionDetails) { console.log(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); continue; }
  const file = join(outDir, `demo-${kind}.webm`);
  writeFileSync(file, Buffer.from(r.result.result.value, 'base64'));
  console.log('Đã ghi', file);
}
ws.close();
proc.kill();
process.exit(0);
