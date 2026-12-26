// 公式庫：逐條執行驗證。寫錯一個字就會在這裡被抓到。
import { check, report } from './util.mjs';
import { PIECE, SOLVED, applyAll, colorOf, isHome, isSolved, parseAlg, parseGroups, sameState, solvedLike } from '../js/core/cube.js';
import { OLL, OLL_GROUPS } from '../js/data/oll.js';
import { PLL, PLL_GROUPS } from '../js/data/pll.js';
import { F2L, F2L_GROUPS } from '../js/data/f2l.js';
import { sameLook } from '../js/app/demo.js';
import { AUF, CROSS_POS, SLOTS, caseState, findF2L, findOLL, findPLL, ollKey, pairKey, pllKey, slotDone, crossCount } from '../js/solver/cases.js';

const F2L_POS = [...CROSS_POS, ...SLOTS.flatMap((s) => [s.corner, s.edge])];
const intact = (s, positions) => positions.every((p) => PIECE[p].every((q) => s[q] === solvedLike(s)[q]));
const sameCase = (key, a, b) => AUF.some((u) => key(applyAll(a, u)) === key(b));
const algsOf = (c) => [c.alg, ...c.alt];

for (const c of [...OLL, ...PLL, ...F2L]) {
  for (const alg of algsOf(c)) {
    let moves;
    try { moves = parseAlg(alg); } catch (e) { check(`${c.set} ${c.id}`, false, e.message); continue; }
    check(`${c.set} ${c.id} 分段顯示`, parseGroups(alg).flatMap((g) => g.moves).join() === moves.join(), alg);
  }
}

// ---- OLL：不動前兩層、解完頂面同色、57 種各不相同、形狀分組正確 ----
const ollSeen = new Map();
for (const c of OLL) {
  const s0 = caseState(parseAlg(c.alg));
  for (const alg of algsOf(c)) {
    const s = caseState(parseAlg(alg));
    check(`OLL ${c.id} 前兩層不變`, intact(s, F2L_POS), alg);
    check(`OLL ${c.id} 其他公式解的是同一種情況`, sameCase(ollKey, s, s0), alg);
  }
  const key = AUF.map((u) => ollKey(applyAll(s0, u))).sort()[0];
  check(`OLL ${c.id} 不重複`, !ollSeen.has(key), `和 OLL ${ollSeen.get(key)} 相同`);
  ollSeen.set(key, c.id);
  const on = [1, 5, 7, 3].map((i) => colorOf(s0[i]) === colorOf(s0[4]));
  const n = on.filter(Boolean).length;
  const edge = n === 4 ? 'cross' : n === 0 ? 'dot' : on[0] === on[2] ? 'line' : 'L';
  const group = OLL_GROUPS.find((g) => g.id === c.group);
  if (group.edge) check(`OLL ${c.id} 屬於${group.name}`, group.edge === edge, `實際是 ${edge}`);
  if (c.group === 'corners') check(`OLL ${c.id} 四角已好`, [0, 2, 6, 8].every((i) => colorOf(s0[i]) === colorOf(s0[4])));
}
check('OLL 57 種', ollSeen.size === 57, String(ollSeen.size));
check('OLL 分組涵蓋 1–57', OLL_GROUPS.flatMap((g) => g.ids).sort((a, b) => a - b).join() === Array.from({ length: 57 }, (_, i) => i + 1).join());

// ---- PLL：解完整顆完成、21 種各不相同、分組正確 ----
const pllSeen = new Map();
for (const c of PLL) {
  const s0 = caseState(parseAlg(c.alg));
  for (const alg of algsOf(c)) {
    const s = caseState(parseAlg(alg));
    check(`PLL ${c.id} 前兩層不變`, intact(s, F2L_POS), alg);
    check(`PLL ${c.id} 頂面同色`, [0, 1, 2, 3, 5, 6, 7, 8].every((i) => colorOf(s[i]) === colorOf(s[4])), alg);
    const same = AUF.some((u) => AUF.some((v) => pllKey(applyAll(caseState([...parseAlg(c.alg), ...v]), u)) === pllKey(s)));
    check(`PLL ${c.id} 其他公式解的是同一種情況`, same, alg);
  }
  const keys = AUF.flatMap((u) => AUF.map((v) => pllKey(applyAll(caseState([...parseAlg(c.alg), ...v]), u))));
  const key = keys.sort()[0];
  check(`PLL ${c.id} 不重複`, !pllSeen.has(key), `和 ${pllSeen.get(key)} 相同`);
  pllSeen.set(key, c.id);
  const moved = (ids) => ids.filter((i) => !isHome(s0, s0[i])).length;
  const e = moved([1, 3, 5, 7]), k = moved([0, 2, 6, 8]);
  if (c.group === 'edges') check(`PLL ${c.id} 只動邊塊`, k === 0 && e > 0, `角 ${k} 邊 ${e}`);
  if (c.group === 'corners') check(`PLL ${c.id} 只動角塊`, e === 0 && k > 0, `角 ${k} 邊 ${e}`);
}
check('PLL 21 種', pllSeen.size === 21, String(pllSeen.size));
check('PLL 分組齊全', PLL_GROUPS.flatMap((g) => g.ids).length === 21);

// ---- PLL 說明文字的依據：各側面實際的樣子（條=整條、燈=車頭燈、左/右=2×1 靠左或靠右） ----
const LOOK = {
  Ua: '燈燈條燈', Ub: '燈燈條燈', H: '燈燈燈燈', Z: '燈燈燈燈', Aa: '左-燈右', Ab: '左燈-右', E: '----', T: '左-右燈', F: '---條',
  Ja: '條左左左', Jb: '右右右條', Ra: '左--燈', Rb: '燈--右', Ga: '右--燈', Gb: '-右-燈', Gc: '--左燈', Gd: '-左-燈',
  Y: '左右--', V: '左--右', Na: '右右右右', Nb: '左左左左',
};
for (const c of PLL) {
  const s = caseState(parseAlg(c.alg));
  const got = [[18, 19, 20], [9, 10, 11], [45, 46, 47], [36, 37, 38]].map((ix) => {
    const [a, b, e] = ix.map((i) => colorOf(s[i]));
    return a === b && b === e ? '條' : a === e ? '燈' : a === b ? '左' : b === e ? '右' : '-';
  }).join('');
  check(`PLL ${c.id} 側面特徵`, got === LOOK[c.id], `前右後左 ${got}`);
}

// ---- F2L：不動十字與其他三個洞、41 種各不相同、分組正確 ----
const f2lSeen = new Map();
const others = [...CROSS_POS, ...SLOTS.slice(1).flatMap((s) => [s.corner, s.edge])];
for (const c of F2L) {
  const s0 = caseState(parseAlg(c.alg));
  for (const alg of algsOf(c)) {
    const s = caseState(parseAlg(alg));
    check(`F2L ${c.id} 十字與其他洞不變`, intact(s, others), alg);
    check(`F2L ${c.id} 其他公式解的是同一種情況`, sameCase(pairKey, s, s0), alg);
  }
  const key = AUF.map((u) => pairKey(applyAll(s0, u))).sort()[0];
  check(`F2L ${c.id} 不重複`, !f2lSeen.has(key), `和 F2L ${f2lSeen.get(key)} 相同（${key}）`);
  f2lSeen.set(key, c.id);
  const [corner, edge] = pairKey(s0).split('-').map(Number);
  const cIn = PIECE[29].includes(corner), eIn = PIECE[23].includes(edge);
  const kind = cIn && eIn ? 'bothIn' : cIn ? 'cornerIn' : eIn ? 'edgeIn' : corner < 9 ? 'up' : 'side';
  check(`F2L ${c.id} 分組`, c.group === kind || (c.group === 'basic' && !cIn && !eIn), `寫 ${c.group}，實際 ${kind}`);
}
check('F2L 41 種', f2lSeen.size === 41, String(f2lSeen.size));
check('F2L 分組名稱齊全', F2L.every((c) => F2L_GROUPS.some((g) => g.id === c.group)));

// ---- 辨識：先隨便轉頂層，找到的公式真的能解 ----
for (const u of AUF) {
  for (const c of OLL) {
    const s = applyAll(caseState(parseAlg(c.alg)), u), hit = findOLL(s);
    check(`辨識 OLL ${c.id}`, hit && hit.case === c && findOLL(applyAll(s, [...hit.before, ...parseAlg(c.alg)])) === null);
  }
  for (const v of AUF) for (const c of PLL) {
    const s = applyAll(caseState([...parseAlg(c.alg), ...v]), u), hit = findPLL(s);
    check(`辨識 PLL ${c.id}`, hit && hit.case && hit.case.id === c.id && isSolved(applyAll(s, [...hit.before, ...parseAlg(hit.case.alg), ...hit.after])), hit && hit.case && hit.case.id);
  }
  for (const c of F2L) {
    const s = applyAll(caseState(parseAlg(c.alg)), u), hit = findF2L(s);
    const done = hit && applyAll(s, [...hit.before, ...parseAlg(hit.case.alg)]);
    check(`辨識 F2L ${c.id}`, hit && hit.case === c && slotDone(done, SLOTS[0]) && crossCount(done) === 4);
  }
}
// ---- PLL 的「長相」說明：把文字拆成一條條說法，逐條和實際狀態對照 ----
const SIDE = { 前: [18, 19, 20], 右: [9, 10, 11], 後: [45, 46, 47], 左: [36, 37, 38] };
const END = { 前: { 左: 0, 右: 2 }, 右: { 前: 0, 後: 2 }, 後: { 右: 0, 左: 2 }, 左: { 後: 0, 前: 2 } }; // 從上往下看，這一面的哪一端靠哪邊
for (const c of PLL) {
  const s = caseState(parseAlg(c.alg));
  const look = {};
  for (const [k, ps] of Object.entries(SIDE)) {
    const [a, b, d] = ps.map((i) => colorOf(s[i]));
    look[k] = a === b && b === d ? 'bar' : a === d ? 'lights' : a === b ? 0 : b === d ? 2 : 'none';
  }
  const all = Object.keys(SIDE), pair = (k) => look[k] === 0 || look[k] === 2;
  const target = (from) => all.find((k) => PIECE[SIDE[k][1]].includes(applyAll(s, parseAlg(c.alg)).indexOf(s[SIDE[from][1]])));
  const bar = /(.)面整條完成/.exec(c.look)?.[1], lights = /(.)面是車頭燈/.exec(c.look)?.[1];
  const others = all.filter((k) => k !== (bar || lights));
  let rules = 0;
  const say = (when, ok) => { if (when) { rules++; check(`PLL ${c.id} 的說明`, ok, `${c.look} ${JSON.stringify(look)}`); } };
  say(bar, look[bar] === 'bar' && others.every((k) => look[k] !== 'bar'));
  say(lights, look[lights] === 'lights' && others.every((k) => look[k] !== 'lights' && look[k] !== 'bar'));
  say(c.look.includes('四面都是車頭燈'), all.every((k) => look[k] === 'lights'));
  say(c.look.includes('其他三面都是車頭燈'), others.every((k) => look[k] === 'lights'));
  say(c.look.includes('沒有車頭燈'), all.every((k) => look[k] !== 'lights' && look[k] !== 'bar'));
  say(c.look.includes('沒有任何兩格同色相鄰'), all.every((k) => look[k] === 'none'));
  say(c.look.includes('其他三面各有一個 2×1'), others.every(pair));
  say(c.look.includes('其他三面都沒有同色塊'), others.every((k) => look[k] === 'none'));
  say(c.look.includes('前左角連同兩側的邊塊都已正確'), look.前 === 0 && look.左 === 2);
  say(c.look.includes('四面都有靠右'), all.every((k) => look[k] === 2));
  say(c.look.includes('四面都有靠左'), all.every((k) => look[k] === 0));
  say(c.look.includes('前、後兩面靠左'), look.前 === END.前.左 && look.後 === END.後.左);
  for (const [, k, e] of c.look.matchAll(/(.)面靠(.)[有的、各]/g)) if (k in SIDE && e in SIDE) say(true, look[k] === END[k][e] && (c.id === 'Y' || all.filter(pair).length === 1));
  say(/前面的邊塊要去(.)邊/.test(c.look), target('前') === /前面的邊塊要去(.)邊/.exec(c.look)?.[1]);
  say(c.look.includes('正對面互換'), target('前') === '後' && target('左') === '右');
  say(c.look.includes('隔壁兩兩互換'), target(target('前')) === '前' && target('前') !== '後');
  check(`PLL ${c.id} 的說明有對照到`, rules >= (/；|，/.test(c.look) ? 2 : 1), `${c.look}（${rules}）`);
}

// ---- 其他寫法：開始的角度和建議寫法不同時，頁面會另外說明 ----
let turned = 0;
for (const c of [...OLL, ...PLL, ...F2L]) for (const alg of c.alt) {
  const s0 = caseState(parseAlg(c.alg)), after = (v) => caseState([...parseAlg(alg), ...v]);
  const same = c.set === 'pll' ? AUF.some((v) => pllKey(after(v)) === pllKey(s0)) : c.set === 'oll' ? ollKey(after([])) === ollKey(s0) : pairKey(after([])) === pairKey(s0);
  if (!same) turned++;
  check(`${c.set} ${c.id} 其他寫法的起始角度`, sameLook(c, alg) === same, `${alg}　應該${same ? '相同' : '不同'}`);
}
check('有些寫法要從另一個角度開始', turned > 0);

check('完成狀態不會誤判', !findOLL(SOLVED) && !findPLL(SOLVED) && !findF2L(SOLVED) && sameState(caseState([]), SOLVED));
report('公式庫');
