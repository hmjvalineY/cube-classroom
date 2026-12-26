// 新手七步法：隨機題全部要能解開，每個階段結束時的狀態要正確，說明文字不能有缺字。
import { check, report, seeded, stats } from './util.mjs';
import { applyAll, colorOf, countMoves, isHome, isSolved, solvedLike, ALL_ORIENTATIONS, SOLVED, parseAlg } from '../js/core/cube.js';
import { randomState } from '../js/core/cubie.js';
import { BEGINNER_STAGES, solveBeginner } from '../js/solver/beginner.js';

const rng = seeded(20261226);
const WE = [1, 3, 5, 7], WC = [0, 2, 6, 8], ME = [21, 23, 48, 50];
const top = (s, i) => colorOf(s[i]) === colorOf(s[4]);
// 每個階段完成後必須成立的條件（階段是累加的）
const DONE = [
  (s) => WE.every((i) => isHome(s, i)),
  (s) => WC.every((i) => isHome(s, i)),
  (s) => ME.every((i) => isHome(s, i)),
  (s) => [1, 3, 5, 7].every((i) => top(s, i)),
  (s) => [0, 2, 6, 8].every((i) => top(s, i)),
  (s) => [27, 29, 33, 35].every((i) => isHome(s, i)),
  (s) => isSolved(s),
];

// 說明文字講的位置、顏色、要不要先轉，必須和這一步實際的狀態與轉法一致
const POSITION = ['轉到洞的上方', '轉到前右方', '排成 T 字', '擺好角度', '擺成橫的', '車頭燈轉到左邊', '完成面轉到後面'];
const NAME = '白紅綠黃橘藍';
function checkText(step, before) {
  const { text } = step;
  const place = step.parts.find((p) => POSITION.includes(p.label));
  const at = place ? applyAll(before, place.moves) : before; // 擺好位置之後的樣子
  const say = (name, ok) => check(`說明與實際一致：${name}`, ok, `${step.title}｜${text}｜${step.parts.map((p) => `${p.label} ${p.moves.join(' ')}`).join('／')}`);
  let m;
  if (step.stage === 1 && (m = /洞的正上方，(這時)?白色朝(.)/.exec(text))) {
    say('底角要不要先轉', Boolean(place) === text.startsWith('先把'));
    say('白色朝哪邊', at.indexOf(step.focus.find((i) => colorOf(i) === 0)) === { 上: 8, 右: 9, 前: 20 }[m[2]]);
  }
  if (step.stage === 1 && text.includes('已經在對的洞裡')) say('角塊在洞裡', [29, 26, 15].includes(at.indexOf(step.focus[0])));
  if (step.stage === 2 && (m = /側面的(.)色.*朝上的是(.)色，(.)色中心在(.)邊，所以往(.)插入/.exec(text))) {
    say('中層要不要先轉頂層', Boolean(place?.moves.some((x) => x[0] === 'U')) === text.startsWith('先轉頂層'));
    say('T 字的顏色', [at[19], at[22]].every((i) => NAME[colorOf(i)] === m[1]) && NAME[colorOf(at[7])] === m[2] && m[2] === m[3]);
    say('插入方向', NAME[colorOf(at[m[4] === '右' ? 13 : 40])] === m[2] && m[4] === m[5] && step.parts.at(-1).label === `往${m[4]}插入`);
  }
  if (step.stage >= 3 && /剛好|轉頂層|把整顆轉過來/.test(text) && step.parts.length && !/先從任何角度|對到各面的中心/.test(text)) say('頂層要不要先轉', Boolean(place) === !text.includes('剛好'));
  if (step.stage === 3 && text.includes('左後方')) say('L 在左後方', top(at, 1) && top(at, 3));
  if (step.stage === 3 && text.includes('橫的')) say('一字是橫的', top(at, 3) && top(at, 5));
  if (step.stage === 4 && (m = /左前方那個角的黃色(?:剛好)?朝(左|自己)/.exec(text))) say('左前角的黃色朝向', colorOf(at[m[1] === '左' ? 38 : 18]) === 3);
  if (step.stage === 4 && text.includes('魚頭')) say('魚頭在左前方', top(at, 6) && ![0, 2, 8].some((i) => top(at, i)));
  if (step.stage === 5 && /車頭燈(剛好)?在左邊/.test(text)) say('車頭燈在左邊', colorOf(at[36]) === colorOf(at[38]));
  if (step.stage === 6 && (m = /側面是(.)色，.色中心在(.)邊/.exec(text))) say('完成面與方向', [45, 46, 47].every((i) => colorOf(at[i]) === colorOf(at[49])) && NAME[colorOf(at[19])] === m[1] && colorOf(at[m[2] === '右' ? 13 : 40]) === colorOf(at[19]));
}

const kinds = [['full', 1500], ['corners', 300], ['middle', 300], ['lastLayer', 300], ['yellowFace', 300], ['permute', 300], ['edgesOnly', 200]];
const total = { simple: [], short: [] };
const reps = { sune: 0, t: 0, u: 0 };
for (const style of ['simple', 'short']) {
  for (const [kind, n] of kinds) {
    for (let i = 0; i < n; i++) {
      // 完整打亂時順便用 24 種拿法測試
      let start = randomState(kind, rng);
      if (kind === 'full') start = applyAll(start, ALL_ORIENTATIONS[i % 24].moves);
      let sol;
      try { sol = solveBeginner(start, { style }); } catch (e) { check(`${kind} #${i}`, false, e.message); continue; }
      let s = start;
      const count = { sune: 0, t: 0, u: 0 };
      sol.steps.forEach((step, k) => {
        checkText(step, s);
        check('文字完整', step.title && step.text && !/undefined|NaN|null/.test(step.title + step.text + step.parts.map((p) => p.label)), JSON.stringify(step));
        for (const p of step.parts) {
          check('有轉法', p.moves.length > 0);
          if (p.alg) check('公式與轉法一致', parseAlg(p.alg).join() === p.moves.join(), p.alg);
          s = applyAll(s, p.moves);
          if (p.label === '小魚公式') count.sune++;
          if (p.label === 'T 公式') count.t++;
          if (p.label.startsWith('三邊換')) count.u++;
        }
        const next = sol.steps[k + 1];
        if (!next || next.stage !== step.stage) {
          for (let g = 0; g <= step.stage; g++) check(`${BEGINNER_STAGES[step.stage].name} 結束後條件 ${g + 1}`, DONE[g](s));
        }
        if (next) check('階段順序遞增', next.stage >= step.stage);
      });
      check(`${kind} 解開`, isSolved(s));
      Object.keys(reps).forEach((k) => { reps[k] = Math.max(reps[k], count[k]); });
      if (kind === 'full') total[style].push(countMoves(sol.steps.flatMap((x) => x.parts.flatMap((p) => p.moves))));
    }
  }
}
check('小魚最多三次', reps.sune <= 3, String(reps.sune));
check('T 公式最多兩次', reps.t <= 2, String(reps.t));
check('三邊換最多兩次', reps.u <= 2, String(reps.u));

// 右手公式的次數要與課文說的一致：朝右 1、朝上 3、朝前 5
const seen = new Map();
for (let i = 0; i < 300; i++) {
  for (const st of solveBeginner(randomState('corners', rng)).steps) {
    const m = /白色朝(.)。接著(?:右手公式重複做 (\d) 次|做一次右手公式)/.exec(st.text);
    if (m) seen.set(m[1], new Set([...(seen.get(m[1]) || []), m[2] || '1']));
  }
}
check('朝右 1 次、朝上 3 次、朝前 5 次', ['右1', '上3', '前5'].every((x) => { const v = seen.get(x[0]); return v && v.size === 1 && v.has(x[1]); }), JSON.stringify([...seen].map(([k, v]) => [k, ...v])));

check('完成的方塊不需要步驟', solveBeginner(SOLVED).steps.length === 0);
console.log(`  步數（好記版）${stats(total.simple)}；（少步版）${stats(total.short)}；小魚最多 ${reps.sune} 次`);
report('新手七步法');
