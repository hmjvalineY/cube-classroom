// 情況辨識：由目前狀態判斷是哪一種 F2L / OLL / PLL，並找出對應公式與要先轉的頂層角度。
// 一律假設十字在底面（D），頂層是最後一層；顏色由中心塊決定，所以哪個顏色朝下都可以。
import { ALL_ORIENTATIONS, PIECE, SOLVED, applyAll, centersOf, colorOf, invert, parseAlg, solvedLike } from '../core/cube.js';
import { OLL } from '../data/oll.js';
import { PLL } from '../data/pll.js';
import { F2L } from '../data/f2l.js';

/** 做公式前先轉頂層的四種角度 */
export const AUF = [[], ['U'], ["U'"], ['U2']];

/**
 * 某公式要解的題目：做完 moves 就會變成完成狀態，且中心與 base 相同。
 * 公式內含整顆翻轉（例如 V 排列的 y）時，會自動換算起始拿法。
 */
export function caseState(moves, base = SOLVED) {
  const back = invert(moves);
  const want = centersOf(base).join();
  for (const o of ALL_ORIENTATIONS) {
    const t = applyAll(o.state, back);
    if (centersOf(t).join() === want) return t;
  }
  throw new Error('找不到對應的起始拿法');
}

// ---------- 各階段的特徵值 ----------

const U_FACE = [0, 1, 2, 3, 5, 6, 7, 8];
const TOP_SIDE = [18, 19, 20, 9, 10, 11, 45, 46, 47, 36, 37, 38]; // 前、右、後、左，各由左到右

/** 頂層「頂色」朝哪裡的分布，決定 OLL 情況 */
export function ollKey(state) {
  const up = colorOf(state[4]);
  let key = '';
  for (const i of U_FACE) key += colorOf(state[i]) === up ? 1 : 0;
  for (const i of TOP_SIDE) key += colorOf(state[i]) === up ? 1 : 0;
  return key;
}
const OLL_DONE = '11111111000000000000';

/** 頂層側面 12 格換算成「屬於哪一側的中心」，決定 PLL 情況 */
export function pllKey(state) {
  const side = new Map([22, 13, 49, 40].map((center, k) => [colorOf(state[center]), k]));
  return TOP_SIDE.map((i) => side.get(colorOf(state[i])) ?? 'x').join('');
}
const PLL_DONE = '000111222333';

/** 前右洞那一組（角塊、邊塊）目前在哪裡、朝哪裡 */
export function pairKey(state) {
  const home = solvedLike(state);
  return `${state.indexOf(home[29])}-${state.indexOf(home[23])}`;
}
const PAIR_DONE = '29-23';

const ollMap = new Map(), pllMap = new Map(), f2lMap = new Map();
for (const c of OLL) ollMap.set(ollKey(caseState(parseAlg(c.alg))), c);
for (const c of F2L) f2lMap.set(pairKey(caseState(parseAlg(c.alg))), c);
for (const c of PLL) {
  for (const after of AUF) {
    const key = pllKey(caseState([...parseAlg(c.alg), ...after]));
    if (!pllMap.has(key)) pllMap.set(key, { case: c, after });
  }
}

/** { case, before }；頂面已同色回傳 null */
export function findOLL(state) {
  if (ollKey(state) === OLL_DONE) return null;
  for (const before of AUF) {
    const hit = ollMap.get(ollKey(applyAll(state, before)));
    if (hit) return { case: hit, before };
  }
  return null;
}

/** { case, before, after }；已完成回傳 null；只差轉頂層時 case 為 null */
export function findPLL(state) {
  if (pllKey(state) === PLL_DONE) return null;
  for (const before of AUF) if (pllKey(applyAll(state, before)) === PLL_DONE) return { case: null, before, after: [] };
  for (const before of AUF) {
    const hit = pllMap.get(pllKey(applyAll(state, before)));
    if (hit) return { case: hit.case, before, after: hit.after };
  }
  return null;
}

/** 前右洞的 F2L 情況 { case, before }；已完成、或有塊卡在別的洞裡時回傳 null */
export function findF2L(state) {
  if (pairKey(state) === PAIR_DONE) return null;
  for (const before of AUF) {
    const hit = f2lMap.get(pairKey(applyAll(state, before)));
    if (hit) return { case: hit, before };
  }
  return null;
}

// ---------- 十字與四個洞的完成狀況 ----------

/** 四個洞的角塊、邊塊位置（各取一張代表貼紙），以及轉到前右方需要的整顆翻轉 */
export const SLOTS = [
  { id: 'FR', name: '前右', corner: 29, edge: 23, toFront: [] },
  { id: 'FL', name: '前左', corner: 27, edge: 21, toFront: ["y'"] },
  { id: 'BL', name: '後左', corner: 33, edge: 50, toFront: ['y2'] },
  { id: 'BR', name: '後右', corner: 35, edge: 48, toFront: ['y'] },
];
/** 底面十字的四個邊：前、右、後、左 */
export const CROSS_POS = [28, 32, 34, 30];

const placed = (state, home, pos) => PIECE[pos].every((p) => state[p] === home[p]);

export function crossCount(state) {
  const home = solvedLike(state);
  return CROSS_POS.filter((p) => placed(state, home, p)).length;
}
export function slotDone(state, slot) {
  const home = solvedLike(state);
  return placed(state, home, slot.corner) && placed(state, home, slot.edge);
}

/** 目前局面走到 CFOP 的哪個階段：cross / f2l / oll / pll / done */
export function stageOf(state) {
  const cross = crossCount(state);
  const slots = SLOTS.filter((x) => slotDone(state, x)).map((x) => x.id);
  let stage = 'cross';
  if (cross === 4) {
    stage = slots.length < 4 ? 'f2l' : ollKey(state) !== OLL_DONE ? 'oll' : pllKey(state) !== PLL_DONE ? 'pll' : 'done';
  }
  return { stage, cross, slots };
}
