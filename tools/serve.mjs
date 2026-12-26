// 本機靜態伺服器（零相依）。
//   node tools/serve.mjs            只在這台電腦開啟
//   node tools/serve.mjs --open     順便開瀏覽器
//   node tools/serve.mjs --lan      同一個 Wi-Fi 的手機也能連（可以操作，但不能離線、不能安裝）
//   node tools/serve.mjs --port 9000
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSW } from './build-sw.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

// 離線功能會記住「這個網址」的內容，所以不用 8080、3000 這類其他專案也常用的連接埠
const PORT = 33333;

export function serve({ root = ROOT, port = PORT, host = '127.0.0.1' } = {}) {
  let building = Promise.resolve();
  const handler = async (req, res) => {
    try {
      let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(root, rel);
      // 不讓網址跳出專案資料夾，也不提供隱藏檔
      if (path.relative(root, file).startsWith('..') || rel.split('/').some((p) => p.startsWith('.'))) throw new Error('forbidden');
      // 瀏覽器來問有沒有新版時重算一次，改完程式重新整理就收得到；資料夾唯讀時沿用原本的
      if (rel === '/sw.js') await (building = building.then(() => buildSW({ root })).catch(() => {}));
      const info = await stat(file);
      if (!info.isFile()) throw new Error('not a file');
      const tag = `"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`;
      const headers = { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: tag };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, headers); res.end(); return; }
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : await readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('找不到檔案');
    }
  };
  const server = createServer(handler);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const running = server.address().port;
      // Windows 連 localhost 會先試 IPv6，沒有回應要等兩秒才換 IPv4，所以兩種都接聽
      const six = createServer(handler);
      six.once('error', () => resolve({ server, port: running })); // 這台電腦關掉了 IPv6 也沒關係
      six.listen(running, '::1', () => resolve({ server, port: running }));
      server.once('close', () => { six.closeAllConnections(); six.close(); });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  await buildSW(); // 檔案有改過的話，讓已安裝的裝置收得到新版
  const wanted = args.includes('--port') ? Number(args[args.indexOf('--port') + 1]) : PORT;
  const lan = args.includes('--lan');
  const open = (url) => {
    if (!args.includes('--open')) return;
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  };
  /** 這個連接埠上的是不是我們自己（重複雙擊啟動檔時） */
  const isOurs = async (port) => {
    try { return (await (await fetch(`http://localhost:${port}/manifest.webmanifest`, { signal: AbortSignal.timeout(1500) })).json()).short_name === '魔方教室'; } catch { return false; }
  };
  let running;
  for (let port = wanted; !running && port < wanted + 20; port++) {
    try { running = await serve({ port, host: lan ? '0.0.0.0' : '127.0.0.1' }); } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e;
      if (await isOurs(port)) {
        console.log(`魔方教室已經在執行了：http://localhost:${port}/`);
        open(`http://localhost:${port}/`);
        await new Promise((r) => setTimeout(r, 500));
        process.exit(0);
      }
    }
  }
  if (!running) { console.error('找不到可用的連接埠'); process.exit(1); }
  const url = `http://localhost:${running.port}/`;
  console.log(`魔方教室已啟動：${url}`);
  if (lan) {
    for (const list of Object.values(networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`同一個 Wi-Fi 的裝置：http://${a.address}:${running.port}/`);
  }
  console.log('關閉這個視窗就會停止。');
  open(url);
}
