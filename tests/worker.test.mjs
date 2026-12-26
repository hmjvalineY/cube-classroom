// 背景程式：八種題型的出題、電腦短解、步數比較。
import { SOLVED, applyAll, isRotation, isSolved, sameState, solvedWith } from '../js/core/cube.js';
import { randomState } from '../js/core/cubie.js';
import { check, report, seeded, stats } from './util.mjs';

const rng = seeded(20260102);
let reply = null;
globalThis.self = { postMessage: (m) => { reply = m; } }; // 假裝自己是瀏覽器的背景執行緒
await import('../js/solver/worker.js');
const ask = (name, ...args) => { self.onmessage({ data: { id: 1, name, args } }); if (reply.error) throw new Error(reply.error); return reply.result; };

ask('warmUp');
for (const kind of ['full', 'easy', 'corners', 'middle', 'lastLayer', 'yellowFace', 'permute', 'edgesOnly']) {
  for (let i = 0; i < 5; i++) {
    const { state, scramble } = ask('scramble', kind);
    check(`${kind}：打亂步驟轉得出題目`, sameState(applyAll(solvedWith(scramble.up, scramble.front), scramble.moves), state) && !isSolved(state));
    check(`${kind}：打亂步驟不用翻整顆`, scramble.moves.every((m) => !isRotation(m)));
  }
}
const lengths = [];
for (let i = 0; i < 6; i++) {
  const state = applyAll(randomState('full', rng), [['x', 'y', 'z2', "x'"][i % 4]]); // 任何拿法都要能解
  const { steps, total } = ask('solve', state, 'shortest');
  check('電腦短解會還原', isSolved(applyAll(state, steps.flatMap((s) => s.parts.flatMap((p) => p.moves)))));
  lengths.push(total);
}
check('電腦短解都在 22 步以內', Math.max(...lengths) <= 22, lengths.join());
console.log(`  電腦短解：${stats(lengths)}`);
const cmp = ask('compare', randomState('full', rng), {});
check('比較三種解法的步數', cmp.beginner > cmp.cfop && cmp.cfop > cmp.shortest && cmp.shortest > 0, JSON.stringify(cmp));
let refused = '';
try { ask('solve', SOLVED.map((x) => (x === 5 ? 10 : x === 10 ? 5 : x)), 'beginner'); } catch (e) { refused = e.message; }
check('不可能的狀態會說明，不會卡住', refused.length > 0);

report('出題與電腦短解');
