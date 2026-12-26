// 解題與出題的背景執行緒：計算時畫面不會卡住。
import { FACES, SOLVED, applyAll, colorOf, countMoves, invert, isSolved } from '../core/cube.js';
import { randomState } from '../core/cubie.js';
import { solveBeginner } from './beginner.js';
import { options, plans, solveCFOP } from './cfop.js';
import { initTables, solveTwoPhase } from './twophase.js';

const movesOf = (solution) => solution.steps.flatMap((s) => s.parts.flatMap((p) => p.moves));

/** 出題：回傳題目狀態，以及從完成狀態轉出它的打亂步驟 */
function scramble(kind) {
  let state, moves;
  if (kind === 'easy') {
    do {
      moves = [];
      while (moves.length < 5) {
        const f = FACES[Math.floor(Math.random() * 6)];
        const last = moves.at(-1)?.[0], before = moves.at(-2)?.[0];
        const opposite = (a, b) => Math.abs(FACES.indexOf(a) - FACES.indexOf(b)) === 3;
        if (f === last || (last && opposite(f, last) && f === before)) continue;
        moves.push(f + ['', "'", '2'][Math.floor(Math.random() * 3)]);
      }
      state = applyAll(SOLVED, moves);
    } while (isSolved(state));
  } else {
    state = randomState(kind);
    moves = invert(solveTwoPhase(state, { timeMs: 200 }));
  }
  return { state, scramble: { kind, moves, up: colorOf(state[4]), front: colorOf(state[22]) } };
}

/** 電腦短解：切成每 5 步一段，方便跟著轉 */
function solveShortest(state) {
  const moves = solveTwoPhase(state, { timeMs: 1200, goodEnough: 17 }) || [];
  const steps = [];
  for (let i = 0; i < moves.length; i += 5) {
    const part = moves.slice(i, i + 5);
    const left = moves.length - i - part.length;
    steps.push({
      stage: 0,
      title: moves.length <= 5 ? `全部 ${moves.length} 步` : `第 ${i + 1}–${i + part.length} 步`,
      text: i === 0
        ? `電腦找到 ${moves.length} 步的解法。它不是一層一層解，所以中途看起來會一直很亂，到最後幾步才突然完成。適合用來快速還原，不適合拿來學。`
        : left ? `照著轉就好，後面還有 ${left} 步。` : '最後一段，轉完就完成。',
      parts: [{ label: '照著轉', moves: part }],
      focus: [],
      home: false,
    });
  }
  return { method: 'shortest', stages: [{ id: 'all', name: '電腦短解', goal: '用很少的步數還原。' }], steps };
}

const api = {
  scramble,
  warmUp() { initTables(); return true; },
  solve(state, method, opts = {}) {
    const solution = method === 'cfop' ? solveCFOP(state, opts) : method === 'shortest' ? solveShortest(state) : solveBeginner(state, opts);
    return { ...solution, total: countMoves(movesOf(solution)) };
  },
  options,
  plans,
  /** 同一題用不同方法各要幾步 */
  compare(state, opts = {}) {
    const count = (solution) => countMoves(movesOf(solution));
    return {
      beginner: count(solveBeginner(state, { style: opts.cornerStyle })),
      cfop: count(solveCFOP(state, { color: opts.color, twoLook: opts.twoLook })),
      shortest: (solveTwoPhase(state, { timeMs: 500 }) || []).length,
    };
  },
};

self.onmessage = ({ data: { id, name, args } }) => {
  try {
    self.postMessage({ id, result: api[name](...args) });
  } catch (e) {
    self.postMessage({ id, error: e.message });
  }
};
