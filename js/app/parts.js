// 各分頁共用的小元件。
import { countMoves, parseAlg } from '../core/cube.js';
import { MORE_MOVE_ROWS, MOVE_ROWS } from '../data/basics.js';
import { h, fill, icon, rich } from './dom.js';
import { setSetting, settings } from './store.js';
import { token } from './tokens.js';

/** 題型 */
export const KINDS = [
  { id: 'full', name: '完整打亂', note: '每一種狀態出現的機會都一樣，和比賽相同。' },
  { id: 'easy', name: '只轉 5 下', note: '試著自己轉回來，不用任何公式。' },
  { id: 'corners', name: '白色十字已好', note: '從第 2 步練起，也適合練 F2L。' },
  { id: 'middle', name: '第一層已好', note: '從第 3 步中層邊塊練起。' },
  { id: 'lastLayer', name: '前兩層已好', note: '從第 4 步黃色十字練起，也適合練 OLL。' },
  { id: 'yellowFace', name: '黃色十字已好', note: '從第 5 步黃色面練起。' },
  { id: 'permute', name: '黃色面已好', note: '從第 6 步頂層歸位練起，也適合練 PLL。' },
  { id: 'edgesOnly', name: '只剩頂層邊塊', note: '只練最後一步。' },
];
export const kindName = (id) => KINDS.find((k) => k.id === id)?.name ?? '';

export const pageHead = (title, lead, ...extra) => h('header.page-head', h('h1', title), lead ? h('p.lead', rich(lead)) : null, extra);
export const block = (title, ...children) => h('section.block', title ? h('h2', title) : null, children);
export const button = (label, onclick, { kind = '', name = null, ...props } = {}) => h(`button.btn${kind ? `.${kind}` : ''}`, { type: 'button', onclick, ...props }, name ? icon(name, 18) : null, h('span', label));
export const backLink = (href, label) => h('a.back-link', { href }, icon('prev', 18), label);

let groupId = 0;
/** 單選分段鈕（原生 radio，鍵盤方向鍵可用） */
export function segment({ label, value, options, onChange, stacked = false }) {
  const name = `seg${++groupId}`;
  return h(`fieldset.seg${stacked ? '.stacked' : ''}`, h('legend.sr', label), options.map((o) => h('label.seg-item',
    h('input', { type: 'radio', name, value: String(o.value), checked: o.value === value, onchange: () => onChange(o.value) }),
    h('span', h('b', o.name), o.note !== undefined ? h('small', { 'data-note': String(o.value) }, o.note) : null))));
}

/** 開關 */
export const toggle = ({ label, note, value, onChange }) => h('label.switch', h('span', h('b', label), note ? h('small', note) : null),
  h('input', { type: 'checkbox', role: 'switch', checked: value, onchange: (e) => onChange(e.target.checked) }));

/** 題型選單：選了就記住 */
export function kindPicker() {
  const note = h('p.field-note');
  const describe = () => { note.textContent = KINDS.find((k) => k.id === settings.scramble).note; };
  const select = h('select', { onchange: (e) => { setSetting('scramble', e.target.value); describe(); } }, KINDS.map((k) => h('option', { value: k.id }, k.name)));
  select.value = settings.scramble;
  describe();
  return h('div.kind', h('label.field', h('span', '題型'), select), note);
}

/** 輸入公式並執行。run(moves) */
export function algInput(run, { label = '輸入公式' } = {}) {
  const hint = "例如 (R U R' U')6，也可以貼上打亂步驟";
  const note = h('p.field-note', { 'aria-live': 'polite' }, hint);
  const read = () => {
    try {
      const moves = parseAlg(input.value);
      note.classList.remove('bad');
      note.textContent = input.value.trim() ? `共 ${countMoves(moves)} 步` : hint;
      return moves;
    } catch (e) {
      note.classList.add('bad');
      note.textContent = e.message;
      return null;
    }
  };
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': label, oninput: read });
  return h('form.alg-form', { onsubmit: (e) => { e.preventDefault(); const moves = read(); if (moves?.length) run(moves); } }, h('div.alg-row', input, h('button.btn', { type: 'submit' }, '執行')), note);
}

/** 轉法按鍵盤 */
export function movePad(onMove, { more = false, main = true } = {}) {
  const row = (r) => h('div.pad-row', r.title ? h('h3', r.title) : null, r.note ? h('p.field-note', r.note) : null,
    h('div.pad', { class: r.moves.length > 12 ? 'six' : '' }, r.moves.map((m) => token(m, null, { onclick: () => onMove(m) }))));
  return h('div.pads', main ? row({ moves: MOVE_ROWS[0].moves }) : null, more ? MORE_MOVE_ROWS.map(row) : null);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** 開啟對話框；內容自己決定，關閉後自動移除 */
export function openDialog(title, body, { wide = false } = {}) {
  const dialog = h(`dialog.sheet${wide ? '.wide' : ''}`, { 'aria-label': title },
    h('div.sheet-head', h('h2', title), h('button.icon-btn', { type: 'button', 'aria-label': '關閉', onclick: () => dialog.close() }, icon('close', 20))),
    h('div.sheet-body', body));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('pointerdown', (e) => { if (e.target === dialog) dialog.close(); }); // 點外面關閉
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export const formatTime = (ms) => {
  const cs = Math.floor(ms / 10), s = Math.floor(cs / 100), m = Math.floor(s / 60);
  const tail = `${String(s % 60).padStart(m ? 2 : 1, '0')}.${String(cs % 100).padStart(2, '0')}`;
  return m ? `${m}:${tail}` : tail;
};

export { fill };
