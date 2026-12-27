// 由 tools/build-sw.mjs 產生，請不要直接修改。
// 第一次開啟時把整個網頁存到裝置上，之後沒有網路也能用；有新版本時在背景下載，由使用者決定何時更新。
const VERSION = 'dd0aaea110a8';
const FILES = [
  "css/app.css",
  "icons/apple-touch-icon.png",
  "icons/favicon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-192.png",
  "icons/maskable-512.png",
  "./",
  "js/app/demo.js",
  "js/app/dock.js",
  "js/app/dom.js",
  "js/app/free.js",
  "js/app/install.js",
  "js/app/painter.js",
  "js/app/parts.js",
  "js/app/player.js",
  "js/app/pwa.js",
  "js/app/session.js",
  "js/app/settings.js",
  "js/app/stage.js",
  "js/app/store.js",
  "js/app/timer.js",
  "js/app/tokens.js",
  "js/core/cube.js",
  "js/core/cubie.js",
  "js/core/describe.js",
  "js/data/basics.js",
  "js/data/f2l.js",
  "js/data/lessons.js",
  "js/data/oll.js",
  "js/data/pll.js",
  "js/main.js",
  "js/pages/algs.js",
  "js/pages/lab.js",
  "js/pages/learn.js",
  "js/pages/play.js",
  "js/pages/solve.js",
  "js/solver/beginner.js",
  "js/solver/cases.js",
  "js/solver/cfop.js",
  "js/solver/client.js",
  "js/solver/twophase.js",
  "js/solver/worker.js",
  "js/view/cubeview.js",
  "js/view/geometry.js",
  "js/view/thumb.js",
  "manifest.webmanifest"
];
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
