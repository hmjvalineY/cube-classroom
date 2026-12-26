// 新手七步法（層先法）解題器。
// 完全照人的思路走：找塊 → 擺好角度 → 做公式，每一步都附上「看到什麼、為什麼這樣轉」。
//
// 每一步的格式：
//   { stage, title, text, parts: [{ label, moves, alg? }], focus: [貼紙編號], home: 是否標示目的地 }
import {
  PIECE, YELLOW, WHITE, colorOf, apply, applyAll, homeOf, isHome, isSolved, parseAlg, rotationToBring,
} from '../core/cube.js';
import { COLOR_NAME, pieceName } from '../core/describe.js';

export const BEGINNER_STAGES = [
  { id: 'cross', name: '白色十字', goal: '把四個白色邊塊送到底層排成十字，側面顏色也要對到中心。' },
  { id: 'corners', name: '第一層角塊', goal: '把四個白色角塊放進底層，完成第一層。' },
  { id: 'middle', name: '第二層邊塊', goal: '把四個不含黃色的邊塊放進中層。' },
  { id: 'ycross', name: '黃色十字', goal: '讓頂面出現黃色十字，側面顏色先不管。' },
  { id: 'yface', name: '黃色面', goal: '讓整個頂面都是黃色。' },
  { id: 'ycorners', name: '頂層角塊歸位', goal: '把頂層四個角換到正確的位置。' },
  { id: 'yedges', name: '頂層邊塊歸位', goal: '換好最後幾個邊塊，方塊就完成了。' },
];

export const ALG = {
  right: "R U R' U'",
  insertRight: "U R U' R' U' F' U F",
  insertLeft: "U' L' U L U F U' F'",
  cross: "F (R U R' U') F'",
  crossL: "F (U R U' R') F'",
  sune: "(R U R' U) (R U2 R')",
  tPerm: "(R U R' U') (R' F) (R2 U' R') U' (R U R' F')",
  uaPerm: "(R U' R U) (R U R U') (R' U' R2)",
  ubPerm: "(R2 U) (R U R' U') (R' U') (R' U R')",
};

const Y_TURNS = [[], ['y'], ["y'"], ['y2']];
const U_TURNS = [[], ['U'], ["U'"], ['U2']];

// 四個白色邊塊：[白色貼紙, 側面貼紙]
const WHITE_EDGES = [[7, 19], [5, 10], [1, 46], [3, 37]];
// 四個白色角塊的白色貼紙
const WHITE_CORNERS = [8, 6, 0, 2];
// 四個中層邊塊（各取一張）
const MIDDLE_EDGES = [23, 21, 50, 48];
// 黃色邊塊與角塊的黃色貼紙
const YELLOW_EDGES = [28, 30, 32, 34];
const YELLOW_CORNERS = [27, 29, 33, 35];

const cname = (id) => COLOR_NAME[colorOf(id)];
const cost = (moves) => moves.length;
const pieces = (ids) => ids.flatMap((id) => PIECE[id]);

export function solveBeginner(input, { style = 'simple' } = {}) {
  let s = input;
  const steps = [];

  const add = (step) => {
    const parts = (step.parts || [])
      .map((p) => ({ ...p, moves: p.moves || parseAlg(p.alg) }))
      .filter((p) => p.moves.length);
    parts.forEach((p) => { s = applyAll(s, p.moves); });
    steps.push({ focus: [], home: false, ...step, parts });
  };
  const top = (i) => colorOf(s[i]) === colorOf(s[4]);

  if (isSolved(s)) return { method: 'beginner', stages: BEGINNER_STAGES, steps: [] };

  const flip = rotationToBring(s, YELLOW, 'U');
  if (flip.length) {
    add({
      stage: 0,
      title: '先把黃色轉到上面',
      text: '整顆翻過來，讓黃色中心在上、白色中心在下。中心塊永遠不會換位置，所以它是整顆方塊的路標。',
      parts: [{ label: '整顆翻轉', moves: flip }],
      focus: [4, 31],
    });
  }

  whiteCross();
  whiteCorners();
  middleLayer();
  yellowCross();
  yellowFace();
  yellowCorners();
  yellowEdges();

  if (!isSolved(s)) throw new Error('新手解法沒有解開');
  return { method: 'beginner', stages: BEGINNER_STAGES, steps };

  // ---------- 1 白色十字 ----------

  function whiteCross() {
    const isPetal = (st, w) => st.indexOf(w) < 9;
    const settled = (st, w) => isPetal(st, w) || isHome(st, w);
    if (WHITE_EDGES.every(([w]) => isHome(s, w))) return;

    if (!WHITE_EDGES.every(([w]) => settled(s, w))) {
      const already = WHITE_EDGES.filter(([w]) => isPetal(s, w)).length;
      add({
        stage: 0,
        title: '找出四個白色邊塊',
        text: `邊塊只有兩個顏色。這一步只管帶白色的四個邊塊，其他都先不理。目標是讓它們圍在黃色中心旁邊、白色朝上，像一朵小花。${already ? `現在已經有 ${already} 片花瓣了。` : ''}`,
        focus: pieces(WHITE_EDGES.map(([w]) => w)),
      });
      let count = already;
      while (count < 4) {
        const best = nextPetal(isPetal);
        count++;
        add({
          stage: 0,
          title: `小花第 ${count} 片：${pieceName(best.w)}`,
          text: best.text,
          parts: best.parts,
          focus: PIECE[best.w],
        });
      }
    }

    add({
      stage: 0,
      title: '小花完成，準備翻到底下',
      text: '四片花瓣都在頂層了。接著一片一片處理：先讓花瓣「側面」的顏色對到同色中心，再把那一面轉半圈，白色就會到底下。',
      focus: pieces(WHITE_EDGES.map(([w]) => w)),
    });

    let done = WHITE_EDGES.filter(([w]) => isHome(s, w)).length;
    while (done < 4) {
      let best = null;
      for (const [w, side] of WHITE_EDGES) {
        if (!isPetal(s, w)) continue;
        for (const u of U_TURNS) {
          const s1 = applyAll(s, u);
          for (const y of Y_TURNS) {
            const s2 = applyAll(s1, y);
            if (s2.indexOf(side) !== 19 || colorOf(s2[22]) !== colorOf(side)) continue;
            const c = cost(u) * 2 + cost(y);
            if (!best || c < best.c) best = { c, w, side, u, y };
          }
        }
      }
      done++;
      const c = cname(best.side);
      add({
        stage: 0,
        title: `翻下去第 ${done} 片：${pieceName(best.w)}`,
        text: best.u.length
          ? `這片花瓣的側面是${c}色。先轉頂層讓它對到${c}色中心，再把前面轉半圈，白色就到底下了。`
          : `這片花瓣的側面是${c}色，剛好已經對到${c}色中心。直接把前面轉半圈就好。`,
        parts: [{ label: '對齊中心', moves: [...best.u, ...best.y] }, { label: '翻到底下', moves: ['F2'] }],
        focus: PIECE[best.w],
        home: true,
      });
    }
  }

  /** 挑出最省步數的下一片花瓣，並決定怎麼送上去 */
  function nextPetal(isPetal) {
    const freeTop = (st, slot) => colorOf(st[slot]) !== WHITE; // slot：7 是前上、5 是右上
    const makeRoom = (st, slot) => U_TURNS.find((u) => freeTop(applyAll(st, u), slot));
    let best = null;
    const consider = (option) => {
      const c = option.parts.reduce((n, p) => n + p.moves.filter((m) => m[0] !== 'y').length * 10 + p.moves.length, 0);
      if (!best || c < best.c) best = { c, ...option };
    };
    const roomNote = '那個位置上已經有花瓣，所以要先轉頂層讓出空位，才不會把它擠掉。';

    for (const [w] of WHITE_EDGES) {
      if (isPetal(s, w)) continue;
      for (const y of Y_TURNS) {
        const t = applyAll(s, y);
        const at = t.indexOf(w);
        const turn = { label: '轉到看得見的角度', moves: y };
        if (at === 23) {
          const u = makeRoom(t, 5);
          consider({ w, parts: [turn, { label: '讓出空位', moves: u }, { label: '送上頂層', moves: ['R'] }],
            text: `它在中層，白色朝前。右面往上轉一下，它就會升到頂層，而且白色剛好朝上。${u.length ? roomNote : ''}` });
        } else if (at === 12) {
          const u = makeRoom(t, 7);
          consider({ w, parts: [turn, { label: '讓出空位', moves: u }, { label: '送上頂層', moves: ["F'"] }],
            text: `它在中層，白色朝右。前面反時鐘轉一下，它就會升到頂層，而且白色剛好朝上。${u.length ? roomNote : ''}` });
        } else if (at === 28) {
          const u = makeRoom(t, 7);
          consider({ w, parts: [turn, { label: '讓出空位', moves: u }, { label: '送上頂層', moves: ['F2'] }],
            text: `它在底層，白色朝下（從正面看不到白色）。前面轉半圈，直接從底層翻到頂層。${u.length ? roomNote : ''}` });
        } else if (at === 25) {
          for (const u1 of U_TURNS) {
            const t1 = applyAll(t, u1);
            if (!freeTop(t1, 7)) continue;
            const t2 = apply(t1, "F'");
            const u2 = makeRoom(t2, 5);
            consider({ w, parts: [turn, { label: '讓出空位', moves: u1 }, { label: '先到中層', moves: ["F'"] }, { label: '讓出空位', moves: u2 }, { label: '送上頂層', moves: ['R'] }],
              text: `它在底層，白色朝前。直接翻上去白色會朝向側面，所以分兩段：先轉到中層，再用右面送上頂層。${u1.length || u2.length ? roomNote : ''}` });
          }
        } else if (at === 19) {
          const t1 = apply(t, 'F');
          const u = makeRoom(t1, 5);
          consider({ w, parts: [turn, { label: '先到中層', moves: ['F'] }, { label: '讓出空位', moves: u }, { label: '送上頂層', moves: ['R'] }],
            text: `它已經在頂層，但白色朝前，方向反了。先用前面把它轉到中層，再用右面送回頂層，白色就會朝上。${u.length ? roomNote : ''}` });
        }
      }
    }
    return best;
  }

  // ---------- 2 第一層角塊 ----------

  function whiteCorners() {
    if (WHITE_CORNERS.every((w) => isHome(s, w))) return;
    add({
      stage: 1,
      title: '找出四個白色角塊',
      text: '角塊有三個顏色。它的家在底層：白色朝下，另外兩個顏色要對到兩側的中心。這一步會一直用到右手公式 `R U R\' U\'`，先記起來。',
      focus: pieces(WHITE_CORNERS),
    });
    const right = parseAlg(ALG.right);
    for (let guard = 0; guard < 12 && !WHITE_CORNERS.every((w) => isHome(s, w)); guard++) {
      let best = null;
      for (const w of WHITE_CORNERS) {
        if (isHome(s, w)) continue;
        for (const y of Y_TURNS) {
          for (const u of U_TURNS) {
            const t = applyAll(s, [...u, ...y]);
            if (homeOf(w, t) !== 29) continue;            // 它的家要在前右下
            const at = PIECE[t.indexOf(w)][0];
            const above = at === 8, inside = PIECE[29].includes(t.indexOf(w));
            if (!above && !(inside && !u.length)) continue; // 在洞的正上方，或已在洞裡但扭轉
            let n = 0, r = t;
            while (!isHome(r, w)) { r = applyAll(r, right); n++; }
            const c = n * 4 + cost(u) + cost(y) + (inside ? 12 : 0);
            if (!best || c < best.c) best = { c, w, u, y, n, above, face: t.indexOf(w) };
          }
        }
      }
      if (!best) { kickCorner(); continue; }

      const name = pieceName(best.w);
      const where = best.face === 9 ? '右' : best.face === 20 ? '前' : '上';
      const lead = best.u.length || best.y.length ? `先把${name}轉到洞的正上方，這時白色朝${where}。` : `${name}剛好在洞的正上方，白色朝${where}。`;
      let formula, text;
      if (!best.above) {
        formula = { label: `右手公式 × ${best.n}`, moves: repeat(right, best.n) };
        text = `${name}已經在對的洞裡，只是方向扭轉了。不用拿出來，右手公式重複 ${best.n} 次就會轉正。`;
      } else if (style === 'short') {
        const alg = { 右: "R U R'", 前: "F' U' F", 上: "(R U2 R' U') (R U R')" }[where];
        formula = { label: '放進洞裡', alg };
        text = {
          右: `${lead}右面上來接它，頂層推進去，再把右面放回去。`,
          前: `${lead}這是「朝右」的鏡像，改用前面來接它。`,
          上: `${lead}用前四步把白色轉到側面，後三步就和「朝右」一樣。`,
        }[where];
      } else {
        formula = { label: `右手公式 × ${best.n}`, moves: repeat(right, best.n) };
        text = `${lead}${best.n > 1 ? `接著右手公式重複做 ${best.n} 次，它就會用正確的方向掉進去。中途底層會暫時亂掉，做完就會恢復。` : '接著做一次右手公式，它就會用正確的方向掉進去。'}`;
      }
      add({
        stage: 1,
        title: `放進${name}`,
        text,
        parts: [{ label: best.above ? '轉到洞的上方' : '轉到前右方', moves: [...best.u, ...best.y] }, formula],
        focus: PIECE[best.w],
        home: true,
      });
    }
  }

  /** 頂層沒有可用的白色角塊時，把卡在底層的換上來 */
  function kickCorner() {
    for (const y of Y_TURNS) {
      const t = applyAll(s, y);
      const id = t[29];
      const white = PIECE[id].find((x) => colorOf(x) === WHITE);
      if (white === undefined || isHome(t, white)) continue;
      add({
        stage: 1,
        title: `把${pieceName(white)}請上來`,
        text: '它卡在底層的別人家裡。先做一次右手公式把它換到頂層，下一步再送回自己的家。',
        parts: [{ label: '轉到前右方', moves: y }, { label: '右手公式 × 1', alg: `(${ALG.right})` }],
        focus: PIECE[white],
      });
      return;
    }
  }

  // ---------- 3 第二層邊塊 ----------

  function middleLayer() {
    if (MIDDLE_EDGES.every((e) => isHome(s, e))) return;
    add({
      stage: 2,
      title: '找出不含黃色的邊塊',
      text: '中層需要四個邊塊，它們的共同點是「沒有黃色」。在頂層找到這種邊塊，就可以開始放；全都帶黃色的話，代表缺的卡在中層。',
      focus: pieces(MIDDLE_EDGES),
    });
    for (let guard = 0; guard < 12 && !MIDDLE_EDGES.every((e) => isHome(s, e)); guard++) {
      let best = null;
      for (const e of MIDDLE_EDGES) {
        if (isHome(s, e)) continue;
        for (const u of U_TURNS) {
          for (const y of Y_TURNS) {
            const t = applyAll(s, [...u, ...y]);
            if (!PIECE[e].includes(t[19])) continue;           // 轉到前上方
            if (colorOf(t[19]) !== colorOf(t[22])) continue;   // 前面顏色對到中心
            const toRight = colorOf(t[7]) === colorOf(t[13]);
            const c = cost(u) * 2 + cost(y);
            if (!best || c < best.c) best = { c, e, u, y, toRight, front: cname(t[19]), up: cname(t[7]) };
          }
        }
      }
      if (!best) { kickEdge(); continue; }
      const side = best.toRight ? '右' : '左', away = best.toRight ? '左' : '右';
      add({
        stage: 2,
        title: `放進${pieceName(best.e)}`,
        text: `${best.u.length ? `先轉頂層，讓它側面的${best.front}色對到${best.front}色中心` : `它側面的${best.front}色剛好對到${best.front}色中心`}，排成一個 T。朝上的是${best.up}色，${best.up}色中心在${side}邊，所以往${side}插入：先把它往${away}撥開，再接回來。`,
        parts: [
          { label: '排成 T 字', moves: [...best.u, ...best.y] },
          { label: `往${side}插入`, alg: best.toRight ? "(U R U' R') (U' F' U F)" : "(U' L' U L) (U F U' F')" },
        ],
        focus: PIECE[best.e],
        home: true,
      });
    }
  }

  function kickEdge() {
    for (const y of Y_TURNS) {
      const t = applyAll(s, y);
      const id = t[23];
      if (isHome(t, id)) continue;
      const own = homeOf(id, t) === 12;
      add({
        stage: 2,
        title: `把${pieceName(id)}請出來`,
        text: own
          ? '頂層的邊塊都帶黃色，代表缺的卡在中層。這塊位置對、但兩色顛倒了。做一次「往右插入」把它換到頂層，再重新放。'
          : '頂層的邊塊都帶黃色，代表缺的卡在中層。做一次「往右插入」，用別的邊塊把它換到頂層。',
        parts: [{ label: '轉到前右方', moves: y }, { label: '往右插入', alg: "(U R U' R') (U' F' U F)" }],
        focus: PIECE[id],
      });
      return;
    }
  }

  // ---------- 4 黃色十字 ----------

  function yellowCross() {
    const shape = () => {
      const on = [1, 5, 7, 3].map(top); // 後、右、前、左
      const n = on.filter(Boolean).length;
      if (n === 4) return 'cross';
      if (n === 0) return 'dot';
      return on[0] === on[2] ? 'line' : 'L';
    };
    if (shape() === 'cross') return;
    const toCorner = (u) => (u.length ? '轉頂層，把 L 放到左後方（像 9 點鐘的時針和分針）' : 'L 剛好在左後方（像 9 點鐘的時針和分針）');
    add({
      stage: 3,
      title: '看頂面的黃色形狀',
      text: '只看頂面四個邊的黃色，角落先不管。會有三種形狀：只有中心一個點、L 形、一字形。整個步驟只需要一個公式。',
      focus: pieces(YELLOW_EDGES).filter((i) => colorOf(i) === YELLOW),
    });
    for (let guard = 0; guard < 4 && shape() !== 'cross'; guard++) {
      const now = shape();
      const focus = pieces(YELLOW_EDGES).filter((i) => colorOf(i) === YELLOW);
      if (now === 'dot') {
        add({ stage: 3, title: '點：先做一次公式', focus,
          text: '頂面只有中心是黃色。不用管角度，直接做一次公式，就會變成 L 形。',
          parts: [{ label: '十字公式', alg: ALG.cross }] });
      } else if (now === 'L') {
        const u = U_TURNS.find((k) => { const t = applyAll(s, k); return [1, 3].every((i) => colorOf(t[i]) === YELLOW); });
        if (style === 'short') {
          add({ stage: 3, title: 'L 形：放在左後方', focus,
            text: `${toCorner(u)}。這裡用十字公式的變化版，中間換成 \`U R U' R'\`，一次就能變成十字。`,
            parts: [{ label: '擺好角度', moves: u }, { label: 'L 形公式', alg: ALG.crossL }] });
        } else {
          add({ stage: 3, title: 'L 形：放在左後方', focus,
            text: `${toCorner(u)}，做一次公式，就會變成一字形。`,
            parts: [{ label: '擺好角度', moves: u }, { label: '十字公式', alg: ALG.cross }] });
        }
      } else {
        const u = U_TURNS.find((k) => { const t = applyAll(s, k); return [3, 5].every((i) => colorOf(t[i]) === YELLOW); });
        add({ stage: 3, title: '一字形：擺成橫的', focus,
          text: `${u.length ? '轉頂層，把黃色的線擺成橫的（左右方向），再' : '黃色的線剛好是橫的（左右方向），直接'}做一次公式，黃色十字就完成了。`,
          parts: [{ label: '擺成橫的', moves: u }, { label: '十字公式', alg: ALG.cross }] });
      }
    }
  }

  // ---------- 5 黃色面 ----------

  function yellowFace() {
    const corners = () => [0, 2, 6, 8].filter(top).length;
    if (corners() === 4) return;
    const focus = pieces(YELLOW_CORNERS).filter((i) => colorOf(i) === YELLOW);
    add({
      stage: 4,
      title: '數一數頂面有幾個黃色角',
      text: '黃色十字完成後，朝上的黃色角只會有 0、1、2 或 4 個。這一步只用「小魚公式」，關鍵是做之前看左前方那個角，把角度擺對。',
      focus,
    });
    for (let guard = 0; guard < 4 && corners() !== 4; guard++) {
      const n = corners();
      // 0 個：左前角的黃色朝左；1 個：黃色角放在左前；2 個：左前角的黃色朝前
      const spot = n === 0 ? 38 : n === 1 ? 6 : 18;
      const u = U_TURNS.find((k) => colorOf(applyAll(s, k)[spot]) === YELLOW);
      const text = {
        0: ['頂面沒有黃色角。', '轉頂層，讓左前方那個角的黃色朝左，再', '左前方那個角的黃色剛好朝左，直接'],
        1: ['頂面只有 1 個黃色角，看起來像一條魚。', '轉頂層，把黃色角（魚頭）放到左前方，再', '黃色角（魚頭）剛好在左前方，直接'],
        2: ['頂面有 2 個黃色角。', '轉頂層，讓左前方那個角的黃色朝自己，再', '左前方那個角的黃色剛好朝自己，直接'],
      }[n];
      add({
        stage: 4,
        title: n === 1 ? '小魚：魚頭放左前方' : `${n} 個黃色角：看左前角`,
        text: `${text[0]}${u.length ? text[1] : text[2]}做一次小魚公式。`,
        parts: [{ label: '擺好角度', moves: u }, { label: '小魚公式', alg: ALG.sune }],
        focus,
      });
    }
  }

  // ---------- 6 頂層角塊歸位 ----------

  function yellowCorners() {
    const lights = (st, a, b) => colorOf(st[a]) === colorOf(st[b]);
    const pairs = () => [[18, 20], [9, 11], [45, 47], [36, 38]].filter(([a, b]) => lights(s, a, b)).length;
    const focus = pieces(YELLOW_CORNERS);
    const aligned = () => YELLOW_CORNERS.every((c) => isHome(s, c));
    if (aligned()) return;

    if (pairs() < 4) {
      add({
        stage: 5,
        title: '找「車頭燈」',
        text: '看頂層側面：同一面的左右兩個角如果同色，就像一對車頭燈，代表這兩個角的相對位置是對的。中間的邊塊先不管。',
        focus,
      });
      for (let guard = 0; guard < 3 && pairs() < 4; guard++) {
        const u = U_TURNS.find((k) => lights(applyAll(s, k), 36, 38));
        add(u
          ? { stage: 5, title: '車頭燈放在左邊', focus,
              text: `${u.length ? '轉頂層讓車頭燈在左邊，再' : '車頭燈剛好在左邊，直接'}做一次 T 公式，右邊兩個角就會互換，四個角全部到位。`,
              parts: [{ label: '車頭燈轉到左邊', moves: u }, { label: 'T 公式', alg: ALG.tPerm }] }
          : { stage: 5, title: '沒有車頭燈：先做一次', focus,
              text: '四面都沒有車頭燈，代表斜對角的兩個角要互換。先從任何角度做一次 T 公式，就會出現車頭燈。',
              parts: [{ label: 'T 公式', alg: ALG.tPerm }] });
      }
    }
    if (!aligned()) {
      const u = U_TURNS.find((k) => { const t = applyAll(s, k); return YELLOW_CORNERS.every((c) => isHome(t, c)); });
      add({ stage: 5, title: '頂層轉回對的位置', focus,
        text: '四面都有車頭燈了。轉頂層，讓角的顏色對到各面的中心。',
        parts: [{ label: '對齊中心', moves: u }] });
    }
  }

  // ---------- 7 頂層邊塊歸位 ----------

  function yellowEdges() {
    if (isSolved(s)) return;
    const focus = pieces(YELLOW_EDGES);
    add({
      stage: 6,
      title: '只剩頂層的邊塊',
      text: '看四個側面，找出已經整面同色的那一面。這一步每次會讓三個邊塊輪流換位置，完成的那一塊不會動。',
      focus,
    });
    for (let guard = 0; guard < 3 && !isSolved(s); guard++) {
      const y = Y_TURNS.find((k) => { const t = applyAll(s, k); return colorOf(t[46]) === colorOf(t[49]); });
      if (!y) {
        add({ stage: 6, title: '四面都還沒完成：先做一次', focus,
          text: '四個邊塊都不在家。先從任何角度做一次三邊換公式，就會有一面完成。',
          parts: [{ label: '三邊換公式', alg: ALG.uaPerm }] });
        continue;
      }
      const t = applyAll(s, y);
      const c = cname(t[19]);
      const toRight = colorOf(t[19]) === colorOf(t[13]);
      add({
        stage: 6,
        title: '完成的那一面放後面',
        text: `${y.length ? '把整顆轉過來，讓完成的那一面到後面。' : '完成的那一面剛好在後面。'}前面這塊邊塊的側面是${c}色，${c}色中心在${toRight ? '右' : '左'}邊，所以用往${toRight ? '右' : '左'}換的公式，三個邊塊會一次到位。`,
        parts: [
          { label: '完成面轉到後面', moves: y },
          { label: `三邊換（往${toRight ? '右' : '左'}）`, alg: toRight ? ALG.uaPerm : ALG.ubPerm },
        ],
        focus,
      });
    }
  }
}

function repeat(moves, n) {
  return Array.from({ length: n }, () => moves).flat();
}
