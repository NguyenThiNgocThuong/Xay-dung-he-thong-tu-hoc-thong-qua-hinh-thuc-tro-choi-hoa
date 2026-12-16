// Chạy server (5000) và client (5173) cùng lúc bằng một lệnh, không cần thư viện ngoài.
import { spawn } from 'node:child_process';

const apps = [
  { name: 'server', dir: 'server', color: '\x1b[36m' },
  { name: 'client', dir: 'client', color: '\x1b[32m' },
];

const children = apps.map(({ name, dir, color }) => {
  // shell: true để gọi được npm.cmd trên Windows
  const child = spawn('npm', ['run', 'dev'], { cwd: dir, shell: true });
  const prefix = `${color}[${name}]\x1b[0m `;
  const pipe = (stream, out) =>
    stream.on('data', (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) out.write(`${prefix}${line}\n`);
      }
    });
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    console.log(`${prefix}đã dừng (mã ${code})`);
    stopAll();
  });
  return child;
});

let stopping = false;
function stopAll() {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(c.pid), '/t', '/f']);
    else c.kill();
  }
}

process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
