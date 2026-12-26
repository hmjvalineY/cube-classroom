// 產生 sw.js：列出所有要離線保存的檔案，並用內容算出版本號。
// 改了任何檔案之後都要重跑一次，使用者的裝置才會收到新版。本機伺服器（serve.mjs）會自動做這一步。
//   node tools/build-sw.mjs
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function walk(root, dir) {
  const out = [];
  for (const e of await readdir(path.join(root, dir), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...await walk(root, rel)); else out.push(rel);
  }
  return out;
}

// 首頁記成 ./ 而不是 index.html：有些網頁空間會把 index.html 轉址，轉址過的回應不能拿來開網頁
const template = (version, files) => `// 由 tools/build-sw.mjs 產生，請不要直接修改。
// 第一次開啟時把整個網頁存到裝置上，之後沒有網路也能用；有新版本時在背景下載，由使用者決定何時更新。
const VERSION = '${version}';
const FILES = ${JSON.stringify(files.map((f) => (f === 'index.html' ? './' : f)), null, 2)};
const PREFIX = 'cube-classroom-';
const CACHE = PREFIX + VERSION;

/** 把還沒存下來的檔案補齊 */
async function save() {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async (f) => {
    if (await cache.match(f)) return;
    // 網址加上版本號，才不會拿到網頁空間還沒過期的舊檔
    const res = await fetch(f + '?v=' + VERSION, { cache: 'reload' });
    if (!res.ok) throw new Error(f + ' ' + res.status);
    await cache.put(f, res);
  }));
}

self.addEventListener('install', (e) => e.waitUntil(save()));

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  const root = new URL('./', self.location).pathname;
  const home = request.mode === 'navigate' && (pathname === root || pathname === root + 'index.html');
  e.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(home ? './' : request, { ignoreSearch: true });
    if (hit) return hit;
    // 同一個網域的其他網頁可能會清掉這裡存的檔案，發現不見了就趁有網路時補回來
    if (home) e.waitUntil(save().catch(() => {}));
    return fetch(request);
  })());
});
`;

export async function buildSW({ root = ROOT, write = true } = {}) {
  const files = ['index.html', 'manifest.webmanifest', ...(await Promise.all(['css', 'js', 'icons'].map((d) => walk(root, d)))).flat()].sort();
  const hash = createHash('sha256');
  // 換行符號不影響版本，在不同電腦上產生的結果才會一致
  for (const f of files) hash.update(f).update(f.endsWith('.png') ? await readFile(path.join(root, f)) : (await readFile(path.join(root, f), 'utf8')).replace(/\r\n/g, '\n'));
  const version = hash.digest('hex').slice(0, 12);
  const text = template(version, files);
  const target = path.join(root, 'sw.js');
  const old = await readFile(target, 'utf8').catch(() => '');
  const changed = old.replace(/\r\n/g, '\n') !== text;
  if (changed && write) await writeFile(target, text);
  return { version, files, changed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version, files, changed } = await buildSW();
  console.log(`${changed ? '已更新' : '沒有變動'} sw.js：版本 ${version}，${files.length} 個檔案`);
}
