// 課程示範與公式庫的內容檢查：文字怎麼描述，方塊的實際狀態就要是那樣。
// 執行：node tests/lessons.test.mjs
import { FACES, PIECE, RED, SOLVED, WHITE, YELLOW, applyAll, colorOf, isHome, isSolved, parseAlg, sameState } from '../js/core/cube.js';
import { BASE, buildCase, buildDemo, groupIds } from '../js/app/demo.js';
import { BASICS, BASIC_GROUPS, MORE_MOVE_ROWS, MOVE_ROWS, PATTERNS } from '../js/data/basics.js';
import { LESSONS, LESSON_PARTS } from '../js/data/lessons.js';
import { OLL } from '../js/data/oll.js';
import { PLL } from '../js/data/pll.js';
import { F2L } from '../js/data/f2l.js';
import { BEGINNER_STAGES } from '../js/solver/beginner.js';
import { crossDistance } from '../js/solver/cfop.js';
import { check, report } from './util.mjs';

const expect = (ok, name) => check(name, Boolean(ok));

const at = (state, i) => colorOf(state[i]);
const face = (state, f) => FACES.indexOf(f) * 9;
const center = (state, f) => at(state, face(state, f) + 4);
const top = (state, f, k) => at(state, face(state, f) + k); // 某側面最上排第 k 格

/** 起點的樣子要符合 start 欄位 */
const CLAIMS = {
  solved: (s) => isSolved(s),
  white: (s, v, demo) => at(s, v) === WHITE && demo.focus.includes(s[v]),
  slot: (s, v) => PIECE[v].map((i) => s[i]).sort().join() === PIECE[v].map((i) => BASE[i]).sort().join(),
  twisted: (s, v, demo, c) => (s[c.slot] !== BASE[c.slot]) === v,
  edgeAt: (s, v, demo) => demo.focus.includes(s[v]) && top(s, 'F', 1) === center(s, 'F'),
  side: (s, v) => at(s, 7) === center(s, v),
  top: (s, v) => [1, 3, 5, 7].filter((i) => at(s, i) === YELLOW).join() === v.join(),
  corners: (s, v) => [1, 3, 5, 7].every((i) => at(s, i) === YELLOW) && [0, 2, 6, 8].filter((i) => at(s, i) === YELLOW).length === v,
  at: (s, v) => at(s, v) === YELLOW,
  yellowLights: (s, v) => 'FRBL'.split('').filter((f) => top(s, f, 0) === YELLOW && top(s, f, 2) === YELLOW).sort().join() === [...v].sort().join(),
  lights: (s, v) => 'FRBL'.split('').filter((f) => top(s, f, 0) === top(s, f, 2)).sort().join() === [...v].sort().join(),
  front: (s, v) => top(s, 'F', 1) === center(s, v),
  noneDone: (s) => 'FRBL'.split('').every((f) => top(s, f, 1) !== top(s, f, 0)),
  crossMoves: (s, v) => crossDistance(s, WHITE) === v,
};

const ids = new Set();
let demos = 0;
for (const lesson of LESSONS) {
  expect(!ids.has(lesson.id), `課程代號重複：${lesson.id}`);
  ids.add(lesson.id);
  expect(LESSON_PARTS.some((p) => p.id === lesson.part), `${lesson.id} 的分類不存在`);
  if (lesson.stage !== undefined) expect(Boolean(BEGINNER_STAGES[lesson.stage]), `${lesson.id} 對應的步驟不存在`);
  for (const block of lesson.blocks) {
    // 內文裡用 ` 包起來的都要是看得懂的轉法
    for (const text of [block.text, ...(block.items || [])].filter(Boolean)) {
      const pieces = text.split('`');
      expect(pieces.length % 2 === 1, `${lesson.id} 有沒收尾的 \`：${text.slice(0, 30)}`);
      pieces.filter((_, i) => i % 2).forEach((mv) => { let ok = true; try { parseAlg(mv); } catch { ok = false; } expect(ok, `${lesson.id} 內文的轉法看不懂：${mv}`); });
    }
    if (block.t !== 'demo') continue;
    demos++;
    const name = `${lesson.id}「${block.title}」`;
    const { start, end, steps, grey } = buildDemo(block);
    const moves = steps[0].parts.flatMap((p) => p.moves);
    expect(sameState(applyAll(start, moves), end), `${name} 做完不是終點`);
    expect(at(start, 4) === YELLOW || block.camera, `${name} 不是黃色朝上`);
    if (!block.end && !block.keepSolvedStart) expect(isSolved(end), `${name} 終點不是完成狀態`);
    if (steps[0].home) expect(steps[0].focus.every((id) => isHome(end, id)), `${name} 圈起來的塊沒有歸位`);
    if (grey) expect(steps[0].focus.every((id) => !grey(id)), `${name} 圈起來的塊被顯示成灰色`);
    for (const [k, v] of Object.entries(block.start || {})) {
      expect(Boolean(CLAIMS[k]), `${name} 有沒定義的檢查 ${k}`);
      expect(CLAIMS[k]?.(start, v, steps[0], block.start), `${name} 的起點和說明不符：${k}=${JSON.stringify(v)}`);
    }
  }
}

// 花瓣示範：做完之後那一片白色要朝上
for (const block of LESSONS.find((l) => l.id === 'step1').blocks.filter((b) => b.end)) {
  const { end } = buildDemo(block);
  expect([1, 3, 5, 7].every((i) => at(end, i) === WHITE), `小花示範「${block.title}」終點不是四片白花瓣`);
}

// F2L 基本四型：起點時角和邊都在頂層，而且真的是「分開」或「配好」
for (const block of LESSONS.find((l) => l.id === 'f2l').blocks.filter((b) => b.t === 'demo')) {
  const { start } = buildDemo(block);
  const corner = PIECE[BASE[29]], edge = PIECE[BASE[23]];
  const where = (list) => list.map((id) => start.indexOf(id));
  expect(where(edge).some((i) => i < 9), `F2L「${block.title}」邊塊不在頂層`);
  expect(where(corner).some((i) => i < 9), `F2L「${block.title}」角塊不在頂層`);
  // 配好：相鄰且相貼的兩個面都同色
  const touching = where(edge).every((e) => where(corner).some((c) => Math.floor(c / 9) === Math.floor(e / 9) && colorOf(start[c]) === colorOf(start[e])));
  if (block.title.includes('已經配好')) expect(touching, `F2L「${block.title}」其實沒有配好`);
  if (block.title.startsWith('分開')) expect(!touching, `F2L「${block.title}」其實是配好的`);
}

// ---------- 公式庫 ----------
const twice = (alg, n) => { let s = SOLVED; for (let k = 0; k < n; k++) s = applyAll(s, parseAlg(alg)); return s; };
for (const b of BASICS) {
  expect(BASIC_GROUPS.some((g) => g.id === b.group), `基本公式 ${b.id} 的分類不存在`);
  if (b.look.includes('6 次')) expect(isSolved(twice(b.alg, 6)) && !isSolved(twice(b.alg, 3)) && !isSolved(twice(b.alg, 2)), `${b.name} 連做 6 次沒有回到原樣`);
}
for (const row of [...MOVE_ROWS, ...MORE_MOVE_ROWS]) row.moves.forEach((m) => expect(parseAlg(m).length === 1, `轉法代號 ${m} 有誤`));

const faceColors = (s, f) => Array.from({ length: 9 }, (_, k) => at(s, f * 9 + k));
const pattern = (id) => applyAll(SOLVED, parseAlg(PATTERNS.find((p) => p.id === id).alg));
for (let f = 0; f < 6; f++) {
  const c = faceColors(pattern('checker'), f);
  expect([0, 2, 4, 6, 8].every((k) => c[k] === c[0]) && [1, 3, 5, 7].every((k) => c[k] === c[1]) && c[0] !== c[1], '西洋棋盤的花樣不對');
  const d = faceColors(pattern('dots'), f);
  expect([0, 1, 2, 3, 5, 6, 7, 8].every((k) => d[k] === d[0]) && d[4] !== d[0], '六面圓點的花樣不對');
}
{
  const s = pattern('superflip');
  const homes = groupIds('corners').every((i) => s[i] === i);
  const flipped = groupIds('edges').every((i) => s[i] !== i && PIECE[i].includes(s[i]));
  expect(homes && flipped, '十二邊全翻的花樣不對');
}
for (const p of PATTERNS) {
  expect(p.look.length > 0, `花樣「${p.name}」沒有說明`);
  expect(!isSolved(applyAll(SOLVED, parseAlg(p.alg))), `花樣「${p.name}」沒有變化`);
}

for (const entry of [...OLL, ...PLL, ...F2L, ...BASICS, ...PATTERNS]) {
  for (const alg of [entry.alg, ...entry.alt]) {
    const { start, steps } = buildCase(entry, alg);
    const end = applyAll(start, steps[0].parts[0].moves);
    if (entry.from === 'solved') expect(isSolved(start), `${entry.name} 應該從完成狀態開始`);
    else expect(isSolved(end), `${entry.set}/${entry.id} 示範做完沒有完成`);
    if (entry.set !== 'pattern' && entry.set !== 'basic') expect(at(start, 4) === YELLOW || at(end, 4) !== undefined, '拿法');
  }
}
expect(at(SOLVED, 9) === RED, '顏色編號改變了');

report(`課程 ${LESSONS.length} 課、示範 ${demos} 個`);
