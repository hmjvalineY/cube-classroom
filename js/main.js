// 進入點：建立舞台與播放器、分頁切換、鍵盤、主題、離線安裝。
import { h, fill, icon } from './app/dom.js';
import { Dock } from './app/dock.js';
import { FreeControl } from './app/free.js';
import { Player } from './app/player.js';
import { startInstall } from './app/install.js';
import { onPWA, pwa, setupPWA } from './app/pwa.js';
import { Session } from './app/session.js';
import { openSettings } from './app/settings.js';
import { Stage } from './app/stage.js';
import { flush, onSettings, setSetting, settings } from './app/store.js';
import { Timer } from './app/timer.js';
import { formatTime } from './app/parts.js';
import { countMoves, isSolved, makeMove } from './core/cube.js';
import { algs } from './pages/algs.js';
import { lab } from './pages/lab.js';
import { learn } from './pages/learn.js';
import { play } from './pages/play.js';
import { solve } from './pages/solve.js';
import { solver } from './solver/client.js';

const TABS = [
  { id: 'play', name: '自由轉', icon: 'cube', page: play },
  { id: 'solve', name: '一步步解', icon: 'steps', page: solve },
  { id: 'learn', name: '新手課', icon: 'book', page: learn },
  { id: 'algs', name: '公式庫', icon: 'grid', page: algs },
  { id: 'lab', name: '進階模擬', icon: 'branch', page: lab },
];

const $ = (id) => document.getElementById(id);
const nav = $('nav'), panel = $('panel');

// 簡潔畫面：版面由 css 切換。要排在舞台和控制列前面登記，它們才量得到新的大小
const applyView = () => document.documentElement.classList.toggle('simple', settings.simple);
onSettings((key) => { if (key === 'simple') applyView(); });
applyView();

let stage;
try {
  stage = new Stage($('stage'));
} catch (e) {
  document.documentElement.classList.remove('simple'); // 說明寫在簡潔畫面看不到的地方
  fill(panel, h('div.page', h('h1', '無法顯示 3D 方塊'), h('p', e.message), h('p', '請更新瀏覽器，或確認瀏覽器設定裡的「硬體加速」是開啟的。')));
  throw e;
}

const session = new Session();
const timer = new Timer(session);
const player = new Player(stage);
const free = new FreeControl(stage, session);
const dock = new Dock($('dock'), player);

const go = (path) => { location.hash = `#/${path}`; };
const ctx = {
  stage, session, timer, player, free, dock, go, pending: null,
  /** 從課程跳去練習：出一題指定的題型，並用指定的方法一步步解 */
  practice({ kind, method = 'beginner', twoLook }) { ctx.pending = { kind, method, twoLook }; go('solve'); },
};

// ---------- 自由操作時的共同反應 ----------

session.on((reason) => {
  dock.updateFree();
  if ((reason === 'move' || reason === 'redo') && session.solved && !isSolved(session.start)) {
    stage.view.celebrate();
    stage.say(timer.phase === 'done' ? `還原了！${formatTime(timer.ms)}，${countMoves(session.moves)} 步` : '還原了！', 'good', 5000);
  }
});
free.on(() => dock.updateFree());

// ---------- 分頁 ----------

const settingsButton = (cls, ...content) => h(`button.${cls}`, { type: 'button', title: '設定', 'aria-label': '設定', onclick: () => openSettings({ backShown: () => stage.view.showBack, onReset: route }) }, content);
const installItem = h('button.nav-item.nav-install', { type: 'button', title: '安裝成 App', onclick: startInstall }, icon('install', 24), h('span', '安裝'));
const drawInstall = () => { installItem.hidden = !pwa.offer; };
onPWA(drawInstall);
drawInstall();
fill(nav, h('div.brand', { 'aria-hidden': 'true' }, icon('cube', 28)), TABS.map((t) => h('a.nav-item', { href: `#/${t.id}`, 'data-tab': t.id }, icon(t.icon, 24), h('span', t.name))),
  h('div.nav-foot', installItem, settingsButton('nav-item', icon('gear', 24), h('span', '設定'))));
stage.modeButton.before(settingsButton('tool.settings', icon('gear', 20)));

let current = null, currentPath = null;
const scrolls = new Map(); // 清單頁的捲動位置，從內頁返回時停在原處

function route(event) {
  const path = location.hash.replace(/^#\/?/, '') || 'play';
  const [name, ...args] = path.split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  const tab = TABS.find((t) => t.id === name) || TABS[0];
  if (current?.keepScroll) scrolls.set(currentPath, panel.scrollTop);
  current?.leave();
  current = null;
  free.detach();
  player.unload();
  currentPath = path;
  try {
    current = tab.page(ctx, args);
    fill(panel, current.el);
  } catch (e) {
    if (settings.simple) setSetting('simple', false);
    fill(panel, h('div.page', h('h1', '這一頁出了問題'), h('p', e.message), h('p', h('a', { href: '#/play' }, '回到自由轉'))));
    console.error(e);
  }
  panel.scrollTop = (current?.keepScroll && scrolls.get(path)) || 0;
  for (const a of nav.querySelectorAll('[data-tab]')) { if (a.dataset.tab === tab.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  document.title = `${current?.title ?? tab.name}｜魔方教室`;
  if (event) panel.focus({ preventScroll: true });
}
addEventListener('hashchange', route);
onSettings((key) => { if (key === 'simple' && !settings.simple) current?.shown?.(); });

// ---------- 鍵盤 ----------

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
  const t = e.target;
  const typing = t.matches?.('input:not([type=radio]):not([type=checkbox]), textarea, select');
  if (typing) return;
  const isFree = dock.mode === 'free';
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'z' || k === 'y') {
      e.preventDefault();
      const redo = k === 'y' || e.shiftKey;
      if (isFree) (redo ? free.redo() : free.undo()); else (redo ? player.next() : player.prev());
    }
    return;
  }
  if (e.altKey) return;
  const onControl = t.closest?.('button, a, summary, input, label');
  if (e.key === ' ' && !onControl) { e.preventDefault(); dock.mainButton?.click(); return; }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && t.type !== 'radio') {
    e.preventDefault();
    const back = e.key === 'ArrowLeft';
    if (isFree) (back ? free.undo() : free.redo()); else (back ? player.prev() : player.next());
    return;
  }
  if (/^[rludfbmesxyz]$/i.test(e.key) && !e.repeat) {
    const base = 'xyz'.includes(e.key.toLowerCase()) ? e.key.toLowerCase() : e.key.toUpperCase();
    const move = makeMove(base, e.shiftKey ? -1 : 1);
    if (isFree) free.turn(move); else if (player.script) player.key(move);
  }
});

// ---------- 主題 ----------

const darkSystem = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  document.documentElement.dataset.theme = settings.theme === 'auto' ? (darkSystem.matches ? 'dark' : 'light') : settings.theme;
}
darkSystem.addEventListener('change', applyTheme);
onSettings((key) => { if (key === 'theme') applyTheme(); });
applyTheme();

// ---------- 離線與更新 ----------

setupPWA((apply) => {
  if (document.querySelector('.update-bar')) return;
  const bar = h('div.update-bar', { role: 'status' }, h('span', '有新版本可以用了'), h('button.btn.small', { type: 'button', onclick: () => { current?.sync?.(); flush(); apply(); } }, '更新'), h('button.icon-btn', { type: 'button', 'aria-label': '稍後再說', onclick: () => bar.remove() }, icon('close', 18)));
  document.body.append(bar);
});

addEventListener('pagehide', () => { current?.sync?.(); flush(); });

route();
document.documentElement.classList.add('ready');
// 畫面先出來，再到背景準備解題用的表格
setTimeout(() => solver.warmUp().catch(() => {}), 300);

// 給自動測試用的入口
window.cubeClassroom = { ...ctx, ctx };
