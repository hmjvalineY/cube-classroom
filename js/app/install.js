// 安裝成 App：首頁的安裝列，以及各種瀏覽器的安裝步驟。
// 步驟裡的按鈕名稱，依 Google、Apple、Microsoft 的中文說明網頁。
import { h, fill, icon } from './dom.js';
import { button, copyText, openDialog } from './parts.js';
import { browser, install, onPWA, pwa } from './pwa.js';
import { save, store } from './store.js';

const note = (text) => h('p.field-note', text);
const steps = (...items) => h('ol.bullets', items.map((x) => h('li', x)));
const already = '找不到這些選項時，可能已經裝過了，請從桌面或開始選單開啟「魔方教室」。';

function copyLink() {
  const b = button('複製網址', async () => {
    const ok = await copyText(location.origin + location.pathname);
    fill(b, h('span', ok ? '已複製' : '不能自動複製，請從網址列複製'));
  }, { name: 'copy' });
  return b;
}

const GUIDE = {
  ios: () => steps(['點網址列旁邊的選單按鈕，再點「分享」', icon('share', 18), '。有些版本直接就有「分享」按鈕。'], '往下捲，點「加入主畫面」。', '看到「打開為網頁 App」就讓它開著，再點「加入」。'),
  android: () => steps('點右上角的「⋮」。', '點「安裝並建立捷徑」，比較舊的版本是「加到主畫面」。', '點「安裝」。'),
  edge: () => [note('按網址列右邊的安裝圖示。沒看到圖示的話：'), steps('按右上角的「⋯」。', '選「更多工具」→「應用程式」。', '選「將本網站安裝為應用程式」。'), note(already)],
  chrome: () => [note('按網址列右邊的安裝圖示。沒看到圖示的話：'), steps('按右上角的「⋮」。', '選「投放、儲存及分享」。', '選「將頁面安裝為應用程式」。'), note(already)],
  mac: () => steps('從螢幕最上面的選單選「檔案」→「加入 Dock 中」。', '按「加入」。'),
  line: () => [note('LINE 裡面不能安裝。先改用手機的瀏覽器開啟，再按一次「安裝」。'), h('a.btn.solid', { href: `${location.pathname}?openExternalBrowser=1${location.hash}` }, '用瀏覽器開啟')],
  inapp: () => [note('這是其他 App 裡面的瀏覽器，不能安裝。請改用 Chrome 或 Safari 開啟同一個網址，再按一次「安裝」。'), copyLink()],
  other: () => [note('這個瀏覽器不能把網頁裝成 App。請改用 Edge 或 Chrome 開啟同一個網址。'), copyLink()],
};

/** 這台裝置現在該怎麼裝；狀態改變時會自己更新，不用時要呼叫 off() */
export function installGuide() {
  const el = h('div.install-guide');
  const draw = () => fill(el, pwa.standalone ? note('已經安裝成 App，沒有網路也能用。')
    : pwa.installed ? note('這台裝置已經裝好了，請從桌面或主畫面開啟「魔方教室」。')
      : pwa.prompt ? [note('安裝後可以從桌面或主畫面開啟，沒有網路也能用。'), button('安裝到這台裝置', install, { kind: 'solid', name: 'install' })]
        : !isSecureContext ? note('要安裝成 App，網址必須是 https，或這台電腦的 localhost。')
          : GUIDE[browser()]());
  draw();
  return { el, off: onPWA(draw) };
}

/** 按「安裝」：瀏覽器給了提示就直接裝，沒有就說明步驟 */
export function startInstall() {
  if (pwa.prompt) { install(); return; }
  const guide = installGuide();
  openDialog('安裝成 App', guide.el).addEventListener('close', guide.off);
}

/** 首頁最上面的安裝列；裝好或關掉後就不再出現 */
export function installCard() {
  const el = h('div');
  const draw = () => fill(el, !pwa.offer || store.installHidden ? null : h('section.install-card',
    h('img', { src: 'icons/icon-192.png', width: 44, height: 44, alt: '' }),
    h('div', h('b', '安裝成 App'), h('small', '沒有網路也能用')),
    button('安裝', startInstall, { kind: 'small.solid' }),
    h('button.icon-btn', { type: 'button', title: '不再顯示', 'aria-label': '不再顯示安裝成 App', onclick: () => { store.installHidden = true; save(); draw(); } }, icon('close', 18))));
  draw();
  return { el, off: onPWA(draw) };
}
