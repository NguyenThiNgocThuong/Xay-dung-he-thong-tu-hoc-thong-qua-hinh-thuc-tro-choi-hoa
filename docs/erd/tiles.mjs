// Chụp SVG lớn theo từng ô rồi ghép bằng Python, vì Chrome treo khi chụp một ảnh quá lớn
import { spawn } from 'node:child_process'; import { readFileSync, writeFileSync } from 'node:fs';
const [S, svgPath, outPrefix, scale] = process.argv.slice(2); const sc = +scale;
const p = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=9392', '--user-data-dir=' + S + '/sprof2', 'about:blank']);
const sl = (ms) => new Promise((r) => setTimeout(r, ms)); let t;
for (let i = 0; i < 40; i++) { try { t = await (await fetch('http://127.0.0.1:9392/json')).json(); if (t.length) break; } catch {} await sl(250); }
const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let n = 0; const q = {}; ws.onmessage = (e) => { const m = JSON.parse(e.data); q[m.id]?.(m); };
const send = (method, params = {}) => new Promise((r) => { q[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
const svg = readFileSync(svgPath, 'utf8'); const w = +svg.match(/width="(\d+)"/)[1], h = +svg.match(/height="(\d+)"/)[1];
const TW = 800, TH = 800;
await send('Emulation.setDeviceMetricsOverride', { width: TW, height: TH, deviceScaleFactor: sc, mobile: false });
await send('Runtime.evaluate', { expression: `(()=>{document.body.style.margin='0';document.body.style.overflow='hidden';document.body.innerHTML=${JSON.stringify(svg)};})()` });
await sl(500); const list = [];
for (let y = 0; y < h; y += TH) for (let x = 0; x < w; x += TW) {
  await send('Runtime.evaluate', { expression: `document.querySelector('svg').style.cssText='position:absolute;left:${-x}px;top:${-y}px'` }); await sl(80);
  const s = await send('Page.captureScreenshot', { format: 'png' });
  const f = `${outPrefix}_${x}_${y}.png`; writeFileSync(f, Buffer.from(s.result.data, 'base64')); list.push([x, y, f]);
}
writeFileSync(outPrefix + '.json', JSON.stringify({ w, h, sc, TW, TH, list }));
p.kill(); process.exit();
