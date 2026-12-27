// 設定與學習進度：存在這台裝置的 localStorage，不會上傳到任何地方。

const KEY = 'cube-classroom:v1';

const DEFAULTS = {
  settings: {
    speed: 1,            // 播放速度倍率
    theme: 'auto',       // auto / light / dark
    simple: false,       // 簡潔畫面：放大方塊，只留步驟提示
    labels: true,        // 顯示面代號
    back: null,          // 背面小窗：null 表示依畫面大小決定
    hints: true,         // 顯示箭頭與下一轉
    cornerStyle: 'simple', // 新手角塊：simple 好記、short 少步
    twoLook: false,      // CFOP 用兩段式 OLL / PLL
    crossColor: 0,       // CFOP 十字顏色
    method: 'beginner',
    scramble: 'full',
  },
  learned: {},           // 'oll/27': true
  lessons: {},           // 'step1': true
  times: [],             // 最近的完成時間（毫秒）
  session: null,         // 進行中的題目
  welcomed: false,
  installed: false,      // 這台裝置裝成 App 了
  installHidden: false,  // 使用者關掉了首頁的安裝列
};

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) || {};
    return { ...DEFAULTS, ...raw, settings: { ...DEFAULTS.settings, ...raw.settings } };
  } catch {
    return structuredClone(DEFAULTS); // 無痕模式或資料損壞時用預設值
  }
}

export const store = read();
export const settings = store.settings;

let timer = 0;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 200);
}
export function flush() {
  clearTimeout(timer);
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 儲存空間不可用時只是不記住進度 */ }
}
addEventListener('pagehide', flush);

const watchers = new Set();
/** 設定改變時通知畫面更新 */
export function onSettings(fn) { watchers.add(fn); }
export function setSetting(key, value) {
  settings[key] = value;
  save();
  watchers.forEach((fn) => fn(key, value));
}

export function resetProgress() {
  store.learned = {};
  store.lessons = {};
  store.times = [];
  flush();
}
