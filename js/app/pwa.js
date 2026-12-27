// 離線與安裝：註冊 service worker、保存瀏覽器的安裝提示、通知有新版本。
import { save, store } from './store.js';

const asApp = matchMedia('(display-mode: standalone)');

export const pwa = {
  prompt: null, // 瀏覽器給的安裝提示，使用者按「安裝」時才用
  /** 現在就是從主畫面或桌面開的 */
  get standalone() { return asApp.matches || navigator.standalone === true; },
  /** 這台裝置裝過了（可能是用瀏覽器分頁開著） */
  get installed() { return pwa.standalone || store.installed; },
  /** 值得顯示「安裝」：還沒裝，而且這個瀏覽器裝得了，或換個瀏覽器就能裝 */
  get offer() { return !pwa.installed && isSecureContext && browser() !== 'other'; },
};

/** 哪一種瀏覽器，決定安裝步驟怎麼說明 */
export function browser() {
  const ua = navigator.userAgent;
  if (/\bLine\//.test(ua)) return 'line';
  if (/FBAN|FBAV|Instagram|Barcelona|MicroMessenger|; wv\)/.test(ua)) return 'inapp';
  if (/iPhone|iPad|iPod/.test(ua) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Edg\//.test(ua)) return 'edge';
  if ('onbeforeinstallprompt' in window) return 'chrome';
  return /Mac/.test(ua) && Number(ua.match(/Version\/(\d+).*Safari/)?.[1]) >= 17 ? 'mac' : 'other';
}

const watchers = new Set();
export const onPWA = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
const notify = () => watchers.forEach((fn) => fn());

function remember(installed) {
  if (store.installed !== installed) { store.installed = installed; save(); }
  notify();
}

/** onUpdate(apply)：有新版本時呼叫，apply() 會換成新版並重新整理 */
export function setupPWA(onUpdate) {
  // 瀏覽器只在還沒裝的時候給安裝提示，所以收到就代表沒裝，或裝過又移除了
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pwa.prompt = e; remember(false); });
  addEventListener('appinstalled', () => { pwa.prompt = null; remember(true); });
  asApp.addEventListener('change', () => { if (pwa.standalone) remember(true); });
  if (pwa.standalone) remember(true);
  if (!('serviceWorker' in navigator) || !isSecureContext) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  let updating = false, reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!(hadController || updating) || reloaded) return; // 第一次安裝不用重新整理
    reloaded = true;
    location.reload();
  });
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

/** 跳出瀏覽器的安裝視窗；一個提示只能用一次 */
export async function install() {
  const e = pwa.prompt;
  if (!e) return;
  pwa.prompt = null;
  e.prompt();
  await e.userChoice;
  notify();
}
