// 公式庫用的小圖：頂面俯視圖（OLL、PLL）與立體圖（F2L、花樣）。用 SVG 畫，離線也清楚。
import { FACELETS, PIECE, colorOf, homeOf } from '../core/cube.js';
import { PALETTE } from './cubeview.js';

const svg = (viewBox, body, label) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="thumb" viewBox="${viewBox}" role="img" aria-label="${label}">${body}</svg>`;
  return t.content.firstChild;
};

// 頂層 21 張貼紙在俯視圖上的位置
const CELL = 26, ORIGIN = 21;
const spot = (i) => {
  const f = FACELETS[i];
  const at = (k) => ORIGIN + k * CELL;
  if (f.face === 'U') return { x: at(f.col), y: at(f.row), w: 24, h: 24, r: 4 };
  if (f.face === 'F') return { x: at(f.col), y: ORIGIN + 80, w: 24, h: 8, r: 3 };
  if (f.face === 'B') return { x: at(2 - f.col), y: ORIGIN - 12, w: 24, h: 8, r: 3 };
  if (f.face === 'L') return { x: ORIGIN - 12, y: at(f.col), w: 8, h: 24, r: 3 };
  return { x: ORIGIN + 80, y: at(2 - f.col), w: 8, h: 24, r: 3 };
};
const rect = (i, fill, cls = '') => { const s = spot(i); return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r}" ${fill ? `fill="${fill}"` : ''} class="${cls}"/>`; };
const SIDES = [9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47];

/** OLL：只標出頂色朝哪裡 */
export function ollThumb(state, label = '') {
  const up = colorOf(state[4]);
  const on = (i) => colorOf(state[i]) === up;
  let body = '';
  for (let i = 0; i < 9; i++) body += rect(i, on(i) ? PALETTE[up] : '', on(i) ? 't-on' : 't-off');
  for (const i of SIDES) if (on(i)) body += rect(i, PALETTE[up], 't-on');
  return svg('0 0 120 120', body, label);
}

/** PLL：側面顏色加上移動箭頭 */
export function pllThumb(state, label = '') {
  const up = colorOf(state[4]);
  let body = '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="t-arrowhead"/></marker></defs>';
  for (let i = 0; i < 9; i++) body += rect(i, PALETTE[up], 't-top');
  for (const i of SIDES) body += rect(i, PALETTE[colorOf(state[i])], 't-on');
  const center = (i) => { const s = spot(i); return [s.x + 12, s.y + 12]; };
  const target = (i) => PIECE[homeOf(state[i], state)].find((p) => p < 9);
  for (const i of [0, 1, 2, 3, 5, 6, 7, 8]) {
    const j = target(i);
    if (j === i) continue;
    const both = target(j) === i;
    if (both && j < i) continue; // 互換只畫一條雙向箭頭
    const [x1, y1] = center(i), [x2, y2] = center(j);
    const d = Math.hypot(x2 - x1, y2 - y1), k = 5 / d;
    body += `<line x1="${x1 + (x2 - x1) * k}" y1="${y1 + (y2 - y1) * k}" x2="${x2 - (x2 - x1) * k}" y2="${y2 - (y2 - y1) * k}" class="t-arrow" marker-end="url(#ah)" ${both ? 'marker-start="url(#ah)"' : ''}/>`;
  }
  return svg('0 0 120 120', body, label);
}

const iso = ([x, y, z]) => [((x - z) * 17.6).toFixed(1), (((x + z) * 0.5 - y) * 20).toFixed(1)];
const VISIBLE = [0, 2, 1].flatMap((f) => FACELETS.filter((x) => x.faceIndex === f));

/** 立體圖：看得到上、前、右三面。show(id, i) 回傳 'on'、'soft' 或 'off' */
export function isoThumb(state, show = () => 'on', label = '') {
  let body = '';
  for (const f of VISIBLE) {
    const first = FACELETS[f.faceIndex * 9];
    const a = FACELETS[f.faceIndex * 9 + 1].pos.map((v, k) => (v - first.pos[k]) * 0.45);
    const b = FACELETS[f.faceIndex * 9 + 3].pos.map((v, k) => (v - first.pos[k]) * 0.45);
    const c = f.pos.map((v, k) => v + f.n[k] * 0.5);
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => iso(c.map((v, k) => v + a[k] * p + b[k] * q)).join(',')).join(' ');
    const kind = show(state[f.i], f.i);
    body += `<polygon points="${pts}" class="t-${kind}" ${kind === 'off' ? '' : `fill="${PALETTE[colorOf(state[f.i])]}"`}/>`;
  }
  return svg('-58 -66 116 132', body, label);
}
