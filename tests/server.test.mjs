// 兩種本機伺服器（Node 版與 Windows 內建 PowerShell 版）：檔案類型、不外洩專案以外的檔案、重複啟動。
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import path from 'node:path';
import { ROOT } from '../tools/serve.mjs';
import { check, report } from './util.mjs';

const sleep = (ms, keep = true) => new Promise((r) => { const t = setTimeout(r, ms); if (!keep) t.unref(); }); // keep 為 false 時不會拖住程式結束
/** 直接送出原始路徑；fetch 會先把 .. 整理掉，測不到 */
const get = (port, raw) => new Promise((ok) => {
  const req = request({ host: 'localhost', port, path: raw, timeout: 4000 }, (res) => {
    let size = 0;
    res.on('data', (d) => { size += d.length; });
    res.on('end', () => ok({ status: res.statusCode, type: res.headers['content-type'] || '', size }));
  });
  req.on('error', () => ok({ status: 0 }));
  req.on('timeout', () => req.destroy());
  req.end();
});

async function testServer(name, exe, args, port) {
  const start = () => {
    const child = spawn(exe, [...args, String(port)], { cwd: ROOT, stdio: 'ignore', windowsHide: true });
    child.done = new Promise((r) => child.once('exit', r));
    return child;
  };
  const first = start();
  try {
    let home;
    for (let i = 0; i < 80 && !home?.status; i++) { await sleep(150); home = await get(port, '/'); }
    check(`${name}：首頁`, home.status === 200 && home.type.startsWith('text/html'), JSON.stringify(home));
    for (const [file, type] of [['js/main.js', 'text/javascript'], ['css/app.css', 'text/css'], ['manifest.webmanifest', 'application/manifest+json'], ['icons/icon-192.png', 'image/png'], ['icons/favicon.svg', 'image/svg+xml'], ['sw.js', 'text/javascript'], ['?source=pwa', 'text/html']]) {
      const r = await get(port, `/${file}`);
      check(`${name}：${file}`, r.status === 200 && r.type.startsWith(type) && r.size > 100, JSON.stringify(r));
    }
    for (const bad of ['/no-such-file', '/../README.md/../../x', '/..%2f..%2f..%2fWindows%2fwin.ini', '/js/%2e%2e/%2e%2e/%2e%2e/x', '/.git/config', '/js/.hidden', '/js', '/%', '/C:/Windows/win.ini', '/..%5c..%5cx']) {
      const r = await get(port, bad);
      check(`${name}：${bad} 不提供`, r.status >= 400, JSON.stringify(r));
    }
    const t = Date.now();
    await get(port, '/js/main.js');
    check(`${name}：連線不會卡住`, Date.now() - t < 500, `${Date.now() - t} ms`);
    const second = start();
    const code = await Promise.race([second.done, sleep(9000, false).then(() => 'timeout')]);
    if (code === 'timeout') second.kill();
    check(`${name}：重複啟動會認得已經開著的自己`, code === 0, String(code));
  } finally {
    first.kill();
    await first.done;
  }
}

const port = 34000 + Math.floor(Math.random() * 5000);
const jobs = [testServer('Node', process.execPath, ['tools/serve.mjs', '--port'], port)];
if (process.platform === 'win32') {
  const ps = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  jobs.push(testServer('PowerShell', ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'tools/serve.ps1', '-Port'], port + 100));
}
await Promise.all(jobs);
report('本機伺服器');
