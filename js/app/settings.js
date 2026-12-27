// 設定視窗。
import { h, fill } from './dom.js';
import { installGuide } from './install.js';
import { button, openDialog, segment, toggle } from './parts.js';
import { resetProgress, setSetting, settings } from './store.js';

const KEYS = [
  ['R L U D F B', '轉對應的面，順時針'],
  ['Shift ＋ 字母', '反方向轉'],
  ['M E S、x y z', '轉中層、翻整顆'],
  ['空白鍵', '播放、暫停或下一步'],
  ['← →', '退一轉、進一轉'],
  ['Ctrl ＋ Z', '復原'],
];

export function openSettings({ onReset, backShown }) {
  const guide = installGuide();

  const reset = button('清除學習進度', () => {
    if (reset.dataset.sure) { resetProgress(); onReset(); fill(reset, h('span', '已經清除')); reset.disabled = true; return; }
    reset.dataset.sure = '1';
    fill(reset, h('span', '確定清除？再按一次'));
  }, { kind: 'danger' });

  const dialog = openDialog('設定', [
    h('div.setting', h('h3', '畫面'),
      segment({ label: '畫面', value: settings.simple, options: [{ value: false, name: '完整' }, { value: true, name: '簡潔' }], onChange: (v) => setSetting('simple', v) }),
      h('p.field-note', '簡潔畫面會放大方塊，只留步驟提示。方塊右上角的按鈕也可以切換。')),
    h('div.setting', h('h3', '動畫速度'), segment({ label: '動畫速度', value: settings.speed, options: [{ value: 0.5, name: '慢' }, { value: 1, name: '中' }, { value: 1.75, name: '快' }, { value: 3, name: '飛快' }], onChange: (v) => setSetting('speed', v) })),
    h('div.setting', h('h3', '外觀'), segment({ label: '外觀', value: settings.theme, options: [{ value: 'auto', name: '跟隨系統' }, { value: 'light', name: '淺色' }, { value: 'dark', name: '深色' }], onChange: (v) => setSetting('theme', v) })),
    h('div.setting',
      toggle({ label: '顯示箭頭與公式提示', note: '想測試自己記不記得時可以關掉', value: settings.hints, onChange: (v) => setSetting('hints', v) }),
      toggle({ label: '在方塊上標示面的代號', value: settings.labels, onChange: (v) => setSetting('labels', v) }),
      toggle({ label: '顯示背面小窗', note: '同時看到後面、左面和下面', value: backShown(), onChange: (v) => setSetting('back', v) })),
    h('div.setting', h('h3', '安裝成 App'), guide.el),
    h('div.setting.keys', h('h3', '鍵盤'), h('dl', KEYS.map(([k, v]) => [h('dt', k), h('dd', v)]))),
    h('div.setting', h('h3', '資料'), h('p.field-note', '進度和成績只存在這台裝置，不會上傳。'), reset),
  ]);
  dialog.addEventListener('close', guide.off);
}
