// 把手上的方塊填進來：一次填一面，填完檢查這顆方塊是不是真的轉得出來。
import { colorOf } from '../core/cube.js';
import { stateFromColors } from '../core/cubie.js';
import { COLOR_NAME } from '../core/describe.js';
import { PALETTE } from '../view/cubeview.js';
import { h, fill, icon } from './dom.js';
import { openDialog } from './parts.js';

// 填寫順序與拿法說明；top 是這一面填寫時朝上的那一側是什麼顏色
const FACES = [
  { f: 2, name: '前面（綠）', top: 0, how: '綠色中心朝自己，白色中心朝上。' },
  { f: 1, name: '右面（紅）', top: 0, how: '整顆往左轉一次，紅色中心朝自己，白色仍然在上。' },
  { f: 5, name: '後面（藍）', top: 0, how: '再往左轉一次，藍色中心朝自己，白色仍然在上。' },
  { f: 4, name: '左面（橘）', top: 0, how: '再往左轉一次，橘色中心朝自己，白色仍然在上。' },
  { f: 0, name: '上面（白）', top: 5, how: '轉回綠色朝自己，再整顆往前翻一次：白色朝自己，藍色在上。' },
  { f: 3, name: '下面（黃）', top: 2, how: '翻回綠色朝自己，再整顆往後翻一次：黃色朝自己，綠色在上。' },
];

let draft = null; // 關掉再打開時保留填到一半的內容

export function openPainter(onDone) {
  const colors = draft || Array.from({ length: 54 }, (_, i) => (i % 9 === 4 ? colorOf(i) : null));
  draft = colors;
  let at = 0, brush = 0, bad = new Set();

  const tabs = h('div.paint-tabs', { role: 'tablist', 'aria-label': '選擇要填的面' });
  const how = h('p.paint-how');
  const edge = h('div.paint-edge');
  const grid = h('div.paint-grid');
  const palette = h('div.paint-palette', { role: 'radiogroup', 'aria-label': '選擇顏色' });
  const message = h('p.paint-message', { role: 'status', 'aria-live': 'polite' });
  const prev = h('button.btn', { type: 'button', onclick: () => { at--; draw(); } }, '上一面');
  const next = h('button.btn.solid', { type: 'button', onclick: advance });
  const clear = h('button.btn.quiet', { type: 'button', onclick: () => { colors.forEach((_, i) => { if (i % 9 !== 4) colors[i] = null; }); bad = new Set(); at = 0; say(''); draw(); } }, '全部清掉');

  const faceDone = (f) => Array.from({ length: 9 }, (_, k) => colors[f * 9 + k]).every((c) => c !== null);
  const say = (text) => { message.textContent = text; };

  function advance() {
    if (at < 5 && !FACES.every((x) => faceDone(x.f))) { at = Math.min(5, at + 1); draw(); return; }
    const r = stateFromColors(colors);
    if (r.error) {
      bad = new Set(r.bad);
      say(r.error);
      const first = FACES.findIndex((x) => r.bad.some((i) => Math.floor(i / 9) === x.f));
      if (first >= 0) at = first;
      draw();
      return;
    }
    draft = null;
    dialog.close();
    onDone(r.state);
  }

  function draw() {
    const { f, top, how: text } = FACES[at];
    fill(tabs, FACES.map((x, i) => h('button.paint-tab', {
      type: 'button', role: 'tab', 'aria-selected': String(i === at), 'aria-label': `${x.name}${faceDone(x.f) ? '，已填好' : ''}`,
      class: Array.from(bad).some((p) => Math.floor(p / 9) === x.f) ? 'bad' : '',
      onclick: () => { at = i; draw(); },
    }, h('span.mini-face', Array.from({ length: 9 }, (_, k) => h('i', { style: colors[x.f * 9 + k] === null ? {} : { background: PALETTE[colors[x.f * 9 + k]] } }))), x.name.slice(0, 2))));
    how.textContent = text;
    fill(edge, h('i', { style: { background: PALETTE[top] } }), `這一側是${COLOR_NAME[top]}色`);
    fill(grid, Array.from({ length: 9 }, (_, k) => {
      const i = f * 9 + k, c = colors[i], center = k === 4;
      return h('button.paint-cell', {
        type: 'button', disabled: center, class: bad.has(i) ? 'bad' : '',
        'aria-label': `第 ${Math.floor(k / 3) + 1} 排第 ${(k % 3) + 1} 格：${c === null ? '還沒填' : COLOR_NAME[c]}`,
        style: c === null ? {} : { background: PALETTE[c] },
        onclick: () => { colors[i] = colors[i] === brush ? null : brush; bad.delete(i); if (!bad.size) say(''); draw(); grid.children[k].focus({ preventScroll: true }); },
      }, center ? icon('cube', 18) : null);
    }));
    fill(palette, [0, 3, 2, 5, 1, 4].map((c) => {
      const left = 9 - colors.filter((x) => x === c).length;
      return h('button.paint-color', {
        type: 'button', role: 'radio', 'aria-checked': String(brush === c), 'aria-label': `${COLOR_NAME[c]}色，還剩 ${left} 格`,
        style: { '--c': PALETTE[c] }, onclick: () => { brush = c; draw(); },
      }, h('i'), h('small', { class: left < 0 ? 'over' : '' }, left === 0 ? '滿' : String(left)));
    }));
    prev.disabled = at === 0;
    const all = FACES.every((x) => faceDone(x.f));
    next.textContent = all ? '檢查並開始解' : at === 5 ? '檢查' : '下一面';
  }

  const dialog = openDialog('輸入我手上的方塊', [
    h('p.field-note', '先選顏色，再點格子塗上去。中心已經填好，照著說明翻轉你的方塊就不會弄錯方向。'),
    tabs, how,
    h('div.paint-area', h('div.paint-face', edge, grid), palette),
    message,
    h('div.sheet-actions', clear, h('span.grow'), prev, next),
  ], { wide: true });
  draw();
}
