// CFOP：十字最短步數、F2L 不破壞已完成的部分、完整解法、進階模擬的每個選項都要真的有效。
import { check, report, seeded, stats } from './util.mjs';
import { ALL_ORIENTATIONS, SOLVED, applyAll, colorOf, countMoves, isSolved, parseAlg, rotationToBring } from '../js/core/cube.js';
import { randomState } from '../js/core/cubie.js';
import { SLOTS, crossCount, findOLL, slotDone, stageOf } from '../js/solver/cases.js';
import { bestPairOrder, crossDistance, crossHistogram, crossSolutions, options, pairSolutions, plans, solveCFOP } from '../js/solver/cfop.js';

const rng = seeded(7);
const bad = /undefined|NaN|null|\[object/;

// 與公開的十字步數統計相同，代表距離表正確
check('十字距離分布', crossHistogram().join() === '1,15,158,1394,9809,46381,97254,34966,102', crossHistogram().join());

const turnsOf = (sol) => sol.steps.flatMap((st) => st.parts.flatMap((p) => p.moves));
const total = { full: [], two: [] };
const unmatched = { pair: 0, all: 0 };
for (let i = 0; i < 500; i++) {
  const start = applyAll(randomState('full', rng), ALL_ORIENTATIONS[i % 24].moves);
  for (const twoLook of [false, true]) {
    const color = i % 6;
    let sol;
    try { sol = solveCFOP(start, { color, twoLook }); } catch (e) { check(`#${i} 兩段式 ${twoLook}`, false, e.message); continue; }
    let s = start;
    for (const [k, st] of sol.steps.entries()) {
      check('文字完整', st.title && st.text && !bad.test(st.title + st.text + st.parts.map((p) => p.label)), JSON.stringify(st).slice(0, 200));
      for (const p of st.parts) { if (p.alg) check('公式一致', parseAlg(p.alg).join() === p.moves.join()); s = applyAll(s, p.moves); }
      const g = stageOf(s);
      check('十字顏色在底面', colorOf(s[31]) === color);
      check(`${st.title} 後十字完整`, g.cross === 4);
      if (st.stage >= 2) check('前兩層完整', g.slots.length === 4);
      if (st.stage === 1) { unmatched.all++; if (!st.parts.some((p) => p.ref)) unmatched.pair++; }
      const next = sol.steps[k + 1];
      if (st.stage === 2 && (!next || next.stage === 3)) check('OLL 結束後頂面同色', !findOLL(s));
    }
    check('解開', isSolved(s));
    total[twoLook ? 'two' : 'full'].push(countMoves(turnsOf(sol)));
  }
}
check('完成的方塊不需要步驟', solveCFOP(SOLVED).steps.length === 0);

// 十字：列出的每個解都有效，而且最短的那個和距離表一致
for (let i = 0; i < 60; i++) {
  const s = randomState('full', rng);
  for (let color = 0; color < 6; color++) {
    const t = applyAll(s, rotationToBring(s, color, 'D'));
    const list = crossSolutions(t, { extra: 1, limit: 8 });
    check('十字解有效', list.length > 0 && list.every((m) => crossCount(applyAll(t, m)) === 4));
    check('最短步數一致', Math.min(...list.map((m) => m.length)) === crossDistance(t));
  }
}

// F2L：不動十字與已完成的洞
for (const kind of ['corners', 'middle', 'lastLayer']) {
  for (let i = 0; i < 60; i++) {
    let s = randomState(kind, rng);
    const { seq } = bestPairOrder(s);
    for (const { slot } of seq) {
      const before = SLOTS.filter((x) => slotDone(s, x)).map((x) => x.id);
      const list = pairSolutions(s, slot, { extra: 2, limit: 4 });
      check('有解', list.length > 0);
      for (const m of list) {
        const t = applyAll(s, m);
        check('洞完成且不破壞其他', crossCount(t) === 4 && slotDone(t, slot) && before.every((id) => slotDone(t, SLOTS.find((x) => x.id === id))), m.join(' '));
      }
      s = applyAll(s, list[0]);
    }
  }
}

// 進階模擬：每個選項做完都要前進到下一個階段，或多完成一個洞
const RANK = { cross: 0, f2l: 1, oll: 2, pll: 3, done: 4 };
for (const kind of ['full', 'corners', 'lastLayer', 'yellowFace', 'permute', 'edgesOnly']) {
  for (let i = 0; i < 60; i++) {
    const s = kind === 'full' ? applyAll(randomState(kind, rng), ALL_ORIENTATIONS[i % 24].moves) : randomState(kind, rng);
    const o = options(s);
    if (o.stage === 'done') continue;
    check(`${kind} 有選項`, o.groups.length > 0 && o.groups.every((g) => g.items.length > 0), o.stage);
    for (const it of o.groups.flatMap((g) => g.items)) {
      const t = stageOf(applyAll(s, it.moves));
      check('文字完整', !bad.test(it.title));
      check('步數正確', it.count === countMoves(it.moves));
      const twoStage = /^先/.test(it.title);
      check(`${o.stage} 選項有效：${it.title}`, twoStage ? RANK[t.stage] >= RANK[o.stage] : RANK[t.stage] > RANK[o.stage] || (o.stage === 'f2l' && t.slots.length > o.slots.length), it.moves.join(' '));
    }
  }
}

// 多組完整解法
const best = [];
let slowest = 0;
for (let i = 0; i < 12; i++) {
  const s = randomState('full', rng);
  const t0 = performance.now();
  const list = plans(s);
  slowest = Math.max(slowest, performance.now() - t0);
  check('試算數量', list.length === 6);
  for (const p of list) check('試算有效', isSolved(applyAll(s, p.parts.flatMap((x) => x.moves))) && p.total === p.parts.reduce((n, x) => n + x.count, 0));
  best.push(list[0].total);
}
console.log(`  CFOP 步數 ${stats(total.full)}；兩段式 ${stats(total.two)}`);
console.log(`  F2L 有塊卡在別洞的比例 ${(unmatched.pair / unmatched.all * 100).toFixed(0)}%；試算最佳 ${stats(best)}，最慢 ${slowest.toFixed(0)} 毫秒`);
report('CFOP 與進階分析');
