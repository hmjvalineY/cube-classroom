// 核心：轉法、公式解析、狀態轉換、手動填色檢查。
import {
  FACELETS, SOLVED, apply, applyAll, colorOf, countMoves, invert, isRotation, isSolved, makeMove, moveFromTurn,
  parseAlg, parseGroups, sameState, simplify, solvedWith,
} from '../js/core/cube.js';
import { fromCubie, randomState, stateFromColors, toCubie } from '../js/core/cubie.js';
import { describeMove, pieceName } from '../js/core/describe.js';
import { check, report, seeded } from './util.mjs';

const rng = seeded(20260101);
const BASES = [...'URFDLBurfdlbMESxyz'];
const ALL = BASES.flatMap((b) => [b, `${b}2`, `${b}'`]);
const same = (alg, other, start = SOLVED) => sameState(applyAll(start, parseAlg(alg)), applyAll(start, parseAlg(other)));

// ---------- 轉法 ----------
for (const m of ALL) {
  const s = applyAll(SOLVED, Array.from({ length: 30 }, () => ALL[Math.floor(rng() * ALL.length)]));
  check(`${m} 是一個排列`, new Set(apply(s, m)).size === 54);
  check(`${m} 之後反轉會回來`, sameState(applyAll(s, [m, ...invert([m])]), s));
}
for (const b of BASES) {
  check(`${b} 四次回到原樣`, same(`${b} ${b} ${b} ${b}`, ''));
  check(`${b}2 等於兩次 ${b}`, same(`${b}2`, `${b} ${b}`));
  check(`${b}' 等於三次 ${b}`, same(`${b}'`, `${b} ${b} ${b}`));
}
// 由已知的事實確認方向：前面的貼紙做 R 會到上面，做 F 時上面的貼紙會到右面……
const goes = (move, from, to) => check(`${move}：位置 ${from} 的貼紙到 ${to}`, apply(SOLVED, move)[to] === from);
goes('R', 20, 2); goes('R', 2, 51); goes('R', 9, 11);
goes('L', 0, 18); goes('L', 18, 27);
goes('U', 18, 36); goes('U', 9, 18); goes('U', 0, 2);
goes('D', 24, 15); goes('D', 15, 51);
goes('F', 6, 9); goes('F', 9, 29); goes('F', 18, 20);
goes('B', 2, 36); goes('B', 11, 0);
for (const [a, b] of [["M", "R L' x'"], ['E', "U D' y'"], ['S', "F' B z"], ['r', "R M'"], ['l', 'L M'], ['u', "U E'"], ['d', 'D E'], ['f', 'F S'], ['b', "B S'"], ['x', "R M' L'"], ['y', "U E' D'"], ['z', "F S B'"]]) check(`${a} 等於 ${b}`, same(a, b));
// 每個轉法的循環次數（數學上已知）
for (const [alg, n] of [["R U R' U'", 6], ['R U', 105], ["R U'", 63], ["R U R' U R U2 R'", 6], ["R U R' U' R' F R2 U' R' U' R U R' F'", 2], ["M' U' M U'", 0]]) {
  if (!n) continue;
  let s = SOLVED, k = 0;
  do { s = applyAll(s, parseAlg(alg)); k++; } while (!sameState(s, SOLVED) && k < 1300);
  check(`${alg} 做 ${n} 次會回到原樣`, k === n, `實際 ${k} 次`);
}
// 拖曳用的反推：軸、層、角度 → 轉法
for (let axis = 0; axis < 3; axis++) for (const layer of [-1, 0, 1]) for (const q of [1, 2, 3]) {
  const m = moveFromTurn(axis, layer, q);
  const s = apply(SOLVED, m);
  check(`第 ${axis} 軸第 ${layer} 層轉 ${q} 次：只動那一層`, FACELETS.every((f) => f.pos[axis] === layer || s[f.i] === f.i) && !sameState(s, SOLVED), m);
}
check('轉滿一圈等於沒轉', makeMove('R', 4) === null && moveFromTurn(0, 1, 0) === null);

// ---------- 完成判斷 ----------
for (const [up, front] of [[0, 2], [3, 2], [1, 0], [5, 4]]) check(`整顆翻轉後仍算完成（${up}${front}）`, isSolved(solvedWith(up, front)) && colorOf(solvedWith(up, front)[4]) === up && colorOf(solvedWith(up, front)[22]) === front);
check('轉一下就不是完成', !isSolved(apply(SOLVED, 'R')) && !isSolved(apply(SOLVED, 'M')));

// ---------- 公式解析 ----------
const text = (s) => parseAlg(s).join(' ');
for (const [src, want] of [
  ["R U R' U'", "R U R' U'"], ["RUR'U'", "R U R' U'"], ["(R U R' U')2", "R U R' U' R U R' U'"], ["(R U)'", "U' R'"], ['(R U)x2', 'R U R U'], ['(R U) x2', 'R U x2'], ['(R U)*2', 'R U R U'],
  ['[R, U]', "R U R' U'"], ['[R: U]', "R U R'"], ["[F: [R, U]]", "F R U R' U' F'"], ['[R, U]2', "R U R' U' R U R' U'"],
  ["Rw U Rw'", "r U r'"], ["R2' U3", "R2 U'"], ["R’ U′", "R' U'"], ['（R U）2', 'R U R U'], ['R4', ''], ['', ''], ["R-U.F", 'R U F'], ["M2 E S'", "M2 E S'"], ['x y2 z', 'x y2 z'],
]) check(`解析「${src}」`, text(src) === want, text(src));
for (const [src, want] of [['R U Q', 'Q'], ['(R U', ')'], ['[R, U', ']'], ['Mw', 'Mw'], ['R )', ')'], ['(R U)24 (R U)24 (R U)24 (R U)24 (R U)24 (R U)24 (R U)24 (R U)24 (R U)24', '400'], ['你好', '你']]) {
  let message = '';
  try { parseAlg(src); } catch (e) { message = e.message; }
  check(`「${src.slice(0, 12)}」要說明哪裡看不懂`, message.includes(want), message || '沒有錯誤');
}
check('分組後的內容不變', parseGroups("(R U R' U')3 F2 (U' R)").flatMap((g) => g.moves).join(' ') === text("(R U R' U')3 F2 (U' R)"));
for (const [src, want] of [["R R", 'R2'], ["R L R", 'R2 L'], ["R R'", ''], ["U D U' D'", ''], ["R U U' R'", ''], ['R L2 R2 L', "R' L'"]]) check(`化簡 ${src}`, simplify(parseAlg(src)).join(' ') === want, simplify(parseAlg(src)).join(' '));
check('整顆翻轉不算步數', countMoves(parseAlg('x R U2 y M z')) === 3);
for (let i = 0; i < 200; i++) {
  const moves = Array.from({ length: 25 }, () => ALL[Math.floor(rng() * ALL.length)]);
  check('化簡不改變結果', sameState(applyAll(SOLVED, simplify(moves)), applyAll(SOLVED, moves)));
  check('倒著做回來', sameState(applyAll(applyAll(SOLVED, moves), invert(moves)), SOLVED));
}

// ---------- 說明文字 ----------
const seen = new Set();
for (const m of ALL) { const { title, hint } = describeMove(m); check(`${m} 有說明`, title && hint && !/undefined/.test(title + hint)); seen.add(title); }
check('每個轉法的名稱都不同', seen.size === ALL.length);
check('塊的名稱', pieceName(8) === '白紅綠角塊' && pieceName(5) === '白紅邊塊' && pieceName(4) === '白中心', [8, 5, 4].map(pieceName).join('、'));

// ---------- 狀態轉換與手動填色 ----------
for (let i = 0; i < 300; i++) {
  const s = randomState('full', rng);
  check('塊與貼紙互相轉換', sameState(fromCubie(toCubie(s)), s));
  const r = stateFromColors(Array.from(s, colorOf));
  check('由顏色認出同一個狀態', r.state && sameState(r.state, s), r.error);
}
const colors = Array.from(randomState('full', rng), colorOf);
const swap = (list, a, b) => { const c = [...list]; [c[a], c[b]] = [c[b], c[a]]; return c; };
const solvedColors = Array.from(SOLVED, colorOf);
const errorOf = (c) => stateFromColors(c).error || '沒有錯誤';
for (const [name, c, want] of [
  ['少填一格', colors.map((x, i) => (i === 20 ? null : x)), '還有 1 格'],
  ['顏色數量不對', solvedColors.map((x, i) => (i === 0 ? 1 : x)), '每種顏色都應該是 9 格'],
  ['扭轉一個角塊', (() => { const x = [...solvedColors]; [x[8], x[9], x[20]] = [x[20], x[8], x[9]]; return x; })(), '角塊被扭轉'],
  ['翻轉一個邊塊', swap(solvedColors, 5, 10), '邊塊裝反'],
  ['互換兩個邊塊', swap(solvedColors, 10, 19), '兩塊的位置互換'],
  ['同一塊出現兩次', (() => { const x = [...solvedColors]; x[19] = 1; x[21] = 1; x[12] = 2; x[41] = 2; return x; })(), ''],
]) check(name, errorOf(c).includes(want) && errorOf(c) !== '沒有錯誤', errorOf(c));

report('核心');
