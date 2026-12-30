// node render.mjs <thư mục tạm> [tên...]: chụp svg/*.svg thành png/*.png (nét gấp 2,2 lần)
import { spawn } from 'node:child_process'; import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
const [tmp, ...only] = process.argv.slice(2); const sl = (ms) => new Promise((r) => setTimeout(r, ms)); const port = 9641;
const p = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${tmp}/prof_svg`, 'about:blank']);
let t; for (let i = 0; i < 60; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (t.length) break; } catch {} await sl(250); }
const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let n = 0; const q = {}; ws.onmessage = (e) => { const m = JSON.parse(e.data); q[m.id]?.(m); };
const send = (method, params = {}) => new Promise((r) => { q[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
mkdirSync('png', { recursive: true });
const font = readFileSync('fonts/DejaVuSans.ttf').toString('base64'); // phông sơ đồ use case, nhúng vì máy có thể chưa cài
await send('Runtime.evaluate', { awaitPromise: true, expression: `(async()=>{const f=new FontFace('UCFont','url(data:font/ttf;base64,${font})');await f.load();document.fonts.add(f)})()` });
for (const f of readdirSync('svg').filter((f) => f.endsWith('.svg') && (!only.length || only.includes(f.slice(0, -4))))) {
  const svg = readFileSync('svg/' + f, 'utf8'); const w = Math.ceil(+svg.match(/width="([\d.]+)"/)[1]), h = Math.ceil(+svg.match(/height="([\d.]+)"/)[1]);
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2.2, mobile: false });
  await send('Runtime.evaluate', { expression: `document.body.style.margin='0';document.body.style.overflow='hidden';document.body.innerHTML=${JSON.stringify(svg)};` }); await sl(150);
  const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync('png/' + f.replace('.svg', '.png'), Buffer.from(s.result.data, 'base64'));
}
p.kill(); process.exit();
