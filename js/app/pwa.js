// 離線與安裝：註冊 service worker、保存瀏覽器的安裝提示、通知有新版本。
export const pwa = {
  prompt: null, // 瀏覽器給的安裝提示，使用者按「安裝」時才用
  offlineReady: false,
  get installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
  get iOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
};

const watchers = new Set();
export const onPWA = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
const notify = () => watchers.forEach((fn) => fn());

/** onUpdate(apply)：有新版本時呼叫，apply() 會換成新版並重新整理 */
export function setupPWA(onUpdate) {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pwa.prompt = e; notify(); });
  addEventListener('appinstalled', () => { pwa.prompt = null; notify(); });
  if (!('serviceWorker' in navigator) || !isSecureContext) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  let updating = false, reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!(hadController || updating) || reloaded) return; // 第一次安裝不用重新整理
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker.ready.then(() => { pwa.offlineReady = true; notify(); });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (worker) => onUpdate(() => { updating = true; worker.postMessage('update'); });
    if (reg.waiting && hadController) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker); });
    });
    // 裝成 App 後常常好幾天不關，每次切回來就看一下有沒有新版
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => { /* 瀏覽器停用 service worker 時，線上仍可正常使用 */ });
}

export async function install() {
  const e = pwa.prompt;
  if (!e) return false;
  pwa.prompt = null;
  e.prompt();
  const { outcome } = await e.userChoice;
  notify();
  return outcome === 'accepted';
}
