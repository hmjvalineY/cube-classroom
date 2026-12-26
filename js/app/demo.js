// 把課程示範與公式轉成播放器的腳本。
import { FACELETS, GREEN, PIECE, SOLVED, WHITE, YELLOW, applyAll, colorOf, invert, parseAlg, solvedWith } from '../core/cube.js';
import { caseState } from '../solver/cases.js';

/** 教學示範的標準拿法：黃上綠前 */
export const BASE = solvedWith(YELLOW, GREEN);

// 每張貼紙屬於哪一群
const kindOf = (id) => {
  const colors = PIECE[id].map(colorOf);
  if (colors.length === 1) return 'centers';
  const layer = colors.includes(WHITE) ? 'white' : colors.includes(YELLOW) ? 'yellow' : 'middle';
  return layer + (colors.length === 2 ? 'Edges' : 'Corners');
};
const KIND = FACELETS.map((f) => kindOf(f.i));
const GROUPS = {
  centers: (id) => KIND[id] === 'centers',
  edges: (id) => KIND[id].endsWith('Edges'),
  corners: (id) => KIND[id].endsWith('Corners'),
};
export const groupIds = (name) => FACELETS.map((f) => f.i).filter(GROUPS[name] || ((id) => KIND[id] === name));

/** 示範的起點、終點與步驟 */
export function buildDemo(demo) {
  const parts = demo.parts.map((p) => ({ ...p, moves: parseAlg(p.alg) }));
  const moves = parts.flatMap((p) => p.moves);
  let start, end;
  if (demo.keepSolvedStart) {
    start = BASE;
    end = applyAll(BASE, moves);
  } else if (demo.end) {
    end = applyAll(BASE, parseAlg(demo.end));
    start = applyAll(end, invert(moves));
  } else {
    start = caseState(moves, BASE); // 終點是完成狀態（可能因整顆翻轉而換了拿法）
    end = applyAll(start, moves);
  }
  const at = (positions) => positions.flatMap((p) => PIECE[end[p]]);
  const focus = !demo.focus ? [] : typeof demo.focus === 'string' ? groupIds(demo.focus) : at(demo.focus);

  let grey = null;
  if (demo.show) {
    const shown = new Set([...demo.show.flatMap(groupIds), ...at(demo.showAt || [])]);
    // 頂層的塊只顯示黃色那一張，側面顏色先不管
    if (demo.yellow) for (const f of FACELETS) if (colorOf(f.i) === YELLOW && (KIND[f.i] === 'yellowEdges' || (demo.yellow === 'all' && KIND[f.i] === 'yellowCorners'))) shown.add(f.i);
    grey = (id) => !shown.has(id);
  }
  return {
    start, end, grey,
    steps: [{ title: demo.title, text: demo.text, parts, focus, home: Boolean(demo.home) }],
  };
}

const TWO_LAYERS = new Set([...groupIds('centers'), ...groupIds('whiteEdges'), ...groupIds('whiteCorners'), ...groupIds('middleEdges')]);
const PAIR = [...PIECE[BASE[29]], ...PIECE[BASE[23]]];
const MASK = {
  two: (id) => !TWO_LAYERS.has(id),
  yellow: (id) => !TWO_LAYERS.has(id) && colorOf(id) !== YELLOW,
  yellowEdges: (id) => !TWO_LAYERS.has(id) && !(colorOf(id) === YELLOW && KIND[id] === 'yellowEdges'),
};

/** 公式庫某條公式的起點、要變灰的貼紙、要圈起來的塊 */
export function caseView(entry, alg = entry.alg) {
  const start = entry.set === 'pattern' ? SOLVED : entry.from === 'solved' ? BASE : caseState(parseAlg(alg), BASE);
  const mask = entry.set === 'oll' ? 'yellow' : entry.set === 'f2l' ? 'two' : entry.mask;
  return { start, grey: MASK[mask] ?? null, focus: entry.set === 'f2l' ? PAIR : [] };
}

// 頂層看得到的貼紙：頂面，加上右、前、左、後四個側面最上面一排
const TOP_LAYER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47];
function lookKey(entry, alg) {
  const { start, grey, focus } = caseView(entry, alg);
  if (focus.length) return focus.map((id) => start.indexOf(id)).join();
  const seen = []; // 只比相對關係，不管是哪個顏色
  return TOP_LAYER.map((p) => {
    if (grey?.(start[p])) return '-';
    const c = colorOf(start[p]);
    if (!seen.includes(c)) seen.push(c);
    return seen.indexOf(c);
  }).join('');
}
/** 這個寫法開始時看起來和建議寫法一樣嗎？同一種情況的不同寫法，有些要從另一個角度開始。 */
export const sameLook = (entry, alg) => lookKey(entry, alg) === lookKey(entry, entry.alg);

/** 公式庫某條公式的腳本 */
export function buildCase(entry, alg = entry.alg) {
  const moves = parseAlg(alg);
  const { start, grey, focus } = caseView(entry, alg);
  return {
    start, grey,
    steps: [{ title: entry.name, text: entry.look || '', parts: [{ label: entry.name, moves, alg }], focus, home: entry.set === 'f2l' }],
  };
}
