// CFOP 速解：十字 → F2L 四組 → OLL → PLL。
// 同一套零件供三個地方使用：一步步解（solveCFOP）、進階模擬的「可能的下一步」（options）、
// 以及多組完整解法的比較（plans）。
import {
  CORNERS, EDGES, FACES, SOLVED, PIECE, WHITE, applyAll, centersOf, colorOf, countMoves, invert, isSolved,
  movePerm, parseAlg, rotationToBring, simplify, solvedLike,
} from '../core/cube.js';
import { COLOR_NAME, pieceName } from '../core/describe.js';
import { F2L_GROUPS } from '../data/f2l.js';
import { OLL } from '../data/oll.js';
import { PLL } from '../data/pll.js';
import { AUF, CROSS_POS, SLOTS, crossCount, findF2L, findOLL, findPLL, slotDone, stageOf } from './cases.js';

export const CFOP_STAGES = [
  { id: 'cross', name: '十字', goal: '直接在底層完成十字，不必先做小花。' },
  { id: 'f2l', name: 'F2L 前兩層', goal: '角塊和邊塊配成一組，一次放進一個洞，共四組。' },
  { id: 'oll', name: 'OLL 頂面同色', goal: '用一個公式讓整個頂面同色。' },
  { id: 'pll', name: 'PLL 頂層歸位', goal: '用一個公式把頂層所有的塊換到正確位置。' },
];

const FACE_MOVES = FACES.flatMap((f) => [f, `${f}'`, `${f}2`]);

// 貼紙位置 → 0–23 的編號（邊塊貼紙、角塊貼紙各一套）
const E24 = new Int8Array(54).fill(-1), C24 = new Int8Array(54).fill(-1);
EDGES.flat().forEach((f, i) => { E24[f] = i; });
CORNERS.flat().forEach((f, i) => { C24[f] = i; });
const E_FACELET = EDGES.flat(), C_FACELET = CORNERS.flat();

/** 一串轉法會把每個貼紙位置帶到哪裡 */
function destination(moves) {
  let to = Uint8Array.from({ length: 54 }, (_, i) => i);
  for (const m of moves) {
    const perm = movePerm(m), next = new Uint8Array(54);
    for (let j = 0; j < 54; j++) next[perm[j]] = j;
    to = to.map((p) => next[p]);
  }
  return to;
}
const edgeMap = (to) => Uint8Array.from(E_FACELET, (f) => E24[to[f]]);
const cornerMap = (to) => Uint8Array.from(C_FACELET, (f) => C24[to[f]]);

// ---------- 十字：完整的距離表（四個底邊共 190,080 種狀態） ----------

const crossMoves = FACE_MOVES.map((m) => edgeMap(destination([m])));
const packCross = (e) => e[0] + 24 * (e[1] + 24 * (e[2] + 24 * e[3]));
let crossDist = null;

function crossTable() {
  if (crossDist) return crossDist;
  const dist = new Uint8Array(24 ** 4).fill(255);
  const queue = new Int32Array(190080);
  let head = 0, tail = 0;
  const goal = packCross(CROSS_POS.map((p) => E24[p]));
  dist[goal] = 0;
  queue[tail++] = goal;
  while (head < tail) {
    const cur = queue[head++], d = dist[cur] + 1;
    const a = cur % 24, b = ((cur / 24) | 0) % 24, c = ((cur / 576) | 0) % 24, e = (cur / 13824) | 0;
    for (const m of crossMoves) {
      const next = m[a] + 24 * (m[b] + 24 * (m[c] + 24 * m[e]));
      if (dist[next] === 255) { dist[next] = d; queue[tail++] = next; }
    }
  }
  crossDist = dist;
  return dist;
}

const crossIndex = (state) => {
  const home = solvedLike(state);
  return packCross(CROSS_POS.map((p) => E24[state.indexOf(home[p])]));
};

/** 距離分布（測試用）：第 n 項是最少需要 n 步的十字有幾種 */
export function crossHistogram() {
  const h = [];
  for (const d of crossTable()) if (d < 255) h[d] = (h[d] || 0) + 1;
  return h;
}

/** 底面十字最少還要幾步 */
export const crossDistance = (state) => crossTable()[crossIndex(state)];

// 手感：後面與左面較難轉，排序時往後放
const HARD = { U: 0, R: 0, F: 1, D: 1, L: 2, B: 5 };
const handScore = (moves) => moves.reduce((n, m) => n + 10 + (HARD[m[0]] ?? 3) + (m[1] === '2' ? 1 : 0), 0);

/** 列出十字的解法：最短的全部找，再加上多 extra 步以內的 */
export function crossSolutions(state, { extra = 0, limit = 5 } = {}) {
  const dist = crossTable(), start = crossIndex(state), best = dist[start];
  if (best === 0) return [[]];
  const out = [];
  const path = [];
  const dfs = (node, left, last) => {
    if (out.length >= 300) return;
    if (left === 0) { if (dist[node] === 0) out.push(path.map((m) => FACE_MOVES[m])); return; }
    if (dist[node] === 0) return;
    const a = node % 24, b = ((node / 24) | 0) % 24, c = ((node / 576) | 0) % 24, e = (node / 13824) | 0;
    for (let m = 0; m < 18; m++) {
      const f = (m / 3) | 0;
      if (last >= 0 && (f === last || f + 3 === last)) continue;
      const t = crossMoves[m];
      const next = t[a] + 24 * (t[b] + 24 * (t[c] + 24 * t[e]));
      if (dist[next] > left - 1) continue;
      path.push(m);
      dfs(next, left - 1, f);
      path.pop();
    }
  };
  for (let len = best; len <= best + extra; len++) dfs(start, len, -1);
  return out.sort((x, y) => handScore(x) - handScore(y)).slice(0, limit);
}

// ---------- F2L：只用「插入／取出」片段搜尋，結果就像人會做的解法 ----------

const TRIGGERS = ["R U R'", "R U' R'", "R U2 R'", "F' U F", "F' U' F", "F' U2 F", "R' F R F'", "F R' F' R"].map((t) => parseAlg(t));

const macro = (moves) => {
  const to = destination(moves), from = destination(invert(moves));
  return { moves, cost: moves.length, turnsTop: moves[0][0] === 'U', c: cornerMap(to), e: edgeMap(to), cBack: cornerMap(from), eBack: edgeMap(from) };
};
const TOP_MACROS = ['U', "U'", 'U2'].map((m) => macro([m]));
const SLOT_MACROS = Object.fromEntries(SLOTS.map((slot) => {
  // 從「轉到前右方」的拿法換算回目前拿法的面名
  const faces = centersOf(applyAll(SOLVED, slot.toFront)).map((c) => FACES[c]);
  const map = (m) => faces[FACES.indexOf(m[0])] + m.slice(1);
  return [slot.id, TRIGGERS.map((t) => macro(t.map(map)))];
}));

const pairTables = new Map();

/** 某個洞在「哪些洞還空著」的條件下，每種（角, 邊）位置的最少步數 */
function pairTable(slot, free) {
  const key = `${slot.id}|${free.map((x) => x.id).join()}`;
  let table = pairTables.get(key);
  if (table) return table;
  const macros = [...TOP_MACROS, ...free.flatMap((x) => SLOT_MACROS[x.id])];
  const dist = new Uint8Array(576).fill(255);
  const buckets = Array.from({ length: 40 }, () => []);
  buckets[0].push(C24[slot.corner] * 24 + E24[slot.edge]);
  for (let d = 0; d < buckets.length; d++) {
    for (const node of buckets[d]) {
      if (dist[node] <= d) continue;
      dist[node] = d;
      const c = (node / 24) | 0, e = node % 24;
      for (const m of macros) {
        const prev = m.cBack[c] * 24 + m.eBack[e];
        if (dist[prev] > d + m.cost && d + m.cost < buckets.length) buckets[d + m.cost].push(prev);
      }
    }
  }
  table = { dist, macros };
  pairTables.set(key, table);
  return table;
}

/** 把某個洞那一組放好的解法（不動十字與已完成的洞），由短到長 */
export function pairSolutions(state, slot, { extra = 0, limit = 3 } = {}) {
  const free = SLOTS.filter((x) => x.id === slot.id || !slotDone(state, x));
  const { dist, macros } = pairTable(slot, free);
  const home = solvedLike(state);
  const start = C24[state.indexOf(home[slot.corner])] * 24 + E24[state.indexOf(home[slot.edge])];
  const found = new Map();
  let visits = 0;
  const dfs = (node, left, path, lastTop) => {
    if (dist[node] === 0) {
      const moves = simplify(path);
      const text = moves.join(' ');
      if (!found.has(text)) found.set(text, moves);
      return;
    }
    if (visits++ > 4000) return;
    const c = (node / 24) | 0, e = node % 24;
    for (const m of macros) {
      if (m.turnsTop && lastTop) continue;
      const next = m.c[c] * 24 + m.e[e];
      if (dist[next] + m.cost <= left) dfs(next, left - m.cost, [...path, ...m.moves], m.turnsTop);
    }
  };
  dfs(start, dist[start] + extra, [], false);
  return [...found.values()].sort((a, b) => countMoves(a) - countMoves(b) || handScore(a) - handScore(b)).slice(0, limit);
}

/** 試過所有先後順序，回傳總步數最少的安排：[{ slot, moves }] */
export function bestPairOrder(state) {
  const left = SLOTS.filter((x) => !slotDone(state, x));
  if (!left.length) return { cost: 0, seq: [] };
  let best = null;
  for (const slot of left) {
    const [moves] = pairSolutions(state, slot, { limit: 1 });
    const cost = countMoves(moves);
    if (best && cost >= best.cost) continue;
    const rest = bestPairOrder(applyAll(state, moves));
    if (!best || cost + rest.cost < best.cost) best = { cost: cost + rest.cost, seq: [{ slot, moves }, ...rest.seq] };
  }
  return best;
}

// ---------- 說明文字 ----------

/** 說明前右洞那一組目前在哪裡（狀態已轉到前右方） */
function describePair(state, cross) {
  const home = solvedLike(state);
  const cAt = state.indexOf(home[29]), eAt = state.indexOf(home[23]);
  const slotName = (at, key) => SLOTS.find((x) => PIECE[x[key]].includes(at)).name;
  const cPiece = PIECE[cAt], ePiece = PIECE[eAt];
  let corner, edge;
  if (cPiece.some((p) => p < 9)) corner = cAt < 9 ? `角塊在頂層、${cross}色朝上` : `角塊在頂層、${cross}色朝側面`;
  else if (cPiece.includes(29)) corner = cAt === 29 ? '角塊已經在洞裡' : '角塊在洞裡但方向不對';
  else corner = `角塊卡在${slotName(cAt, 'corner')}的洞裡`;
  if (ePiece.some((p) => p < 9)) edge = '邊塊在頂層';
  else if (ePiece.includes(23)) edge = eAt === 23 ? '邊塊已經在洞裡' : '邊塊在洞裡但顛倒了';
  else edge = `邊塊卡在${slotName(eAt, 'edge')}的洞裡`;
  return `${corner}，${edge}。`;
}

const F2L_TIP = {
  basic: '這是可以直接放進去的基本型。',
  side: '先把兩塊轉成基本型，再放進去。',
  up: '先讓角塊的底色轉到側面，再配對放進去。',
  cornerIn: '先把角塊帶出來和邊塊會合，再一起放回去。',
  edgeIn: '先把邊塊帶出來和角塊會合，再一起放回去。',
  bothIn: '兩塊都要先拿出來，重新配對後再放。',
};

const groupName = (list, id) => list.find((g) => g.id === id).name;

/** 第一段 OLL：先做出頂面十字 */
const EDGE_LOOK = {
  dot: { name: '點變十字', alg: OLL.find((c) => c.no === 2).alg },
  line: { name: '一字變十字', alg: OLL.find((c) => c.no === 45).alg },
  L: { name: 'L 變十字', alg: OLL.find((c) => c.no === 44).alg },
};
function edgeLook(state) {
  const up = colorOf(state[4]);
  const shape = (s) => {
    const on = [1, 5, 7, 3].map((i) => colorOf(s[i]) === up);
    const n = on.filter(Boolean).length;
    return n === 4 ? null : n === 0 ? 'dot' : on[0] === on[2] ? 'line' : 'L';
  };
  const kind = shape(state);
  if (!kind) return null;
  const alg = parseAlg(EDGE_LOOK[kind].alg);
  const before = AUF.find((u) => !shape(applyAll(state, [...u, ...alg])));
  return { ...EDGE_LOOK[kind], before };
}

/** 第一段 PLL：先換好四個角 */
function cornerLook(state) {
  const solvedCorners = (s) => {
    const pairs = [[18, 20], [9, 11], [45, 47], [36, 38]];
    return pairs.every(([a, b]) => colorOf(s[a]) === colorOf(s[b]));
  };
  if (solvedCorners(state)) return null;
  for (const id of ['T', 'Y']) {
    const c = PLL.find((x) => x.id === id);
    const before = AUF.find((u) => solvedCorners(applyAll(state, [...u, ...parseAlg(c.alg)])));
    if (before) return { case: c, before };
  }
  return null;
}

// ---------- 一步步解 ----------

/**
 * CFOP 解題器，輸出格式與新手解法相同。
 * twoLook：OLL、PLL 各拆成兩段（只需要背 16 條左右），適合還沒背完公式的人。
 */
export function solveCFOP(input, { color = WHITE, twoLook = false } = {}) {
  let s = input;
  const steps = [];
  const add = (step) => {
    const parts = (step.parts || []).map((p) => ({ ...p, moves: p.moves || parseAlg(p.alg) })).filter((p) => p.moves.length);
    parts.forEach((p) => { s = applyAll(s, p.moves); });
    steps.push({ focus: [], home: false, ...step, parts });
  };
  const done = () => ({ method: 'cfop', stages: CFOP_STAGES, steps });
  if (isSolved(s)) return done();
  const cross = COLOR_NAME[color];

  // 十字
  const turn = rotationToBring(s, color, 'D');
  const inFrame = applyAll(s, turn);
  if (crossCount(inFrame) < 4) {
    const [moves] = crossSolutions(inFrame, { limit: 1 });
    const home = solvedLike(inFrame);
    add({
      stage: 0,
      title: `${cross}色十字：${moves.length} 步`,
      text: `速解不做小花，直接在底層把${cross}色十字做出來。這一題最少需要 ${moves.length} 步。練習時先看完四個${cross}色邊塊的位置，想好全部步驟再動手，做的時候就可以開始找第一組 F2L。`,
      parts: [{ label: `${cross}色轉到底下`, moves: turn }, { label: '十字', moves }],
      focus: CROSS_POS.flatMap((p) => PIECE[home[p]]),
      home: true,
    });
  } else if (turn.length) {
    add({ stage: 0, title: `${cross}色十字已經完成`, text: `把${cross}色轉到底下，直接開始 F2L。`, parts: [{ label: `${cross}色轉到底下`, moves: turn }] });
  }

  // F2L
  // 每次重新數：解一組時可能剛好順便完成另一組
  const finished = () => SLOTS.filter((x) => slotDone(s, x)).length;
  while (finished() < 4) {
    const { slot } = bestPairOrder(s).seq[0];
    const home = solvedLike(s);
    const cornerId = home[slot.corner], edgeId = home[slot.edge];
    const view = applyAll(s, slot.toFront);
    const pair = describePair(view, cross);
    // 卡在哪個洞是以轉過去之後的角度說的
    const where = slot.toFront.length && pair.includes('卡在') ? `先把這一組的洞轉到前右方，這時${pair}` : pair;
    const hit = findF2L(view);
    add({
      stage: 1,
      title: `第 ${finished() + 1} 組：${pieceName(cornerId)}＋${pieceName(edgeId)}`,
      text: hit
        ? `${where}這是 F2L 第 ${hit.case.no} 種（${groupName(F2L_GROUPS, hit.case.group)}）。${F2L_TIP[hit.case.group]}`
        : `${where}有塊卡在別的洞裡，要先把它帶到頂層，再配對放進前右的洞。`,
      parts: [
        { label: '洞轉到前右方', moves: slot.toFront },
        ...(hit
          ? [{ label: '對好角度', moves: hit.before }, { label: `F2L ${hit.case.no}`, alg: hit.case.alg, ref: `f2l/${hit.case.id}` }]
          : [{ label: '取出並放好', moves: pairSolutions(view, SLOTS[0], { limit: 1 })[0] }]),
      ],
      focus: [...PIECE[cornerId], ...PIECE[edgeId]],
      home: true,
    });
  }

  // OLL
  const topName = COLOR_NAME[colorOf(s[4])];
  const topStickers = () => { const h = solvedLike(s); return [0, 1, 2, 3, 5, 6, 7, 8].map((p) => h[p]); };
  if (twoLook) {
    const look = edgeLook(s);
    if (look) {
      add({
        stage: 2, title: `OLL 第一段：${look.name}`, focus: topStickers(),
        text: `兩段式先只看頂面四個邊，把它們變成${topName}色十字；四個角下一段再處理。`,
        parts: [{ label: '擺好角度', moves: look.before }, { label: look.name, alg: look.alg }],
      });
    }
  }
  const oll = findOLL(s);
  if (oll) {
    add({
      stage: 2, title: `${twoLook ? 'OLL 第二段' : 'OLL'}：${oll.case.no} 號「${oll.case.name}」`, focus: topStickers(),
      text: `只看頂面和側面的${topName}色，認出是 OLL 第 ${oll.case.no} 種。${oll.before.length ? '先轉頂層對好角度，' : '角度剛好，'}做完公式整個頂面就會變成${topName}色。`,
      parts: [{ label: '對好角度', moves: oll.before }, { label: `OLL ${oll.case.no}`, alg: oll.case.alg, ref: `oll/${oll.case.id}` }],
    });
  }

  // PLL
  const layer = () => { const h = solvedLike(s); return [0, 1, 2, 3, 5, 6, 7, 8].flatMap((p) => PIECE[h[p]]); };
  if (twoLook) {
    const look = cornerLook(s);
    if (look) {
      add({
        stage: 3, title: `PLL 第一段：換角（${look.case.id}）`, focus: layer(),
        text: `兩段式先只看四個角。${look.case.id === 'T' ? `${look.before.length ? '找到一對車頭燈，轉頂層把它放在左邊' : '有一對車頭燈，剛好在左邊'}，做 T 排列。` : '四面都沒有車頭燈，是對角互換，做 Y 排列。'}`,
        parts: [{ label: '對好角度', moves: look.before }, { label: `${look.case.id} 排列`, alg: look.case.alg, ref: `pll/${look.case.id}` }],
      });
    }
  }
  const pll = findPLL(s);
  if (pll && pll.case) {
    add({
      stage: 3, title: `${twoLook ? 'PLL 第二段' : 'PLL'}：${pll.case.name}`, focus: layer(),
      text: `${pll.before.length ? '先轉頂層，對成這個樣子：' : ''}${pll.case.look}${pll.after.length ? '做完公式後，再把頂層轉正就完成。' : '做完公式就完成。'}`,
      parts: [
        { label: '對好角度', moves: pll.before },
        { label: pll.case.name, alg: pll.case.alg, ref: `pll/${pll.case.id}` },
        { label: '頂層轉正', moves: pll.after },
      ],
    });
  } else if (pll) {
    add({ stage: 3, title: '頂層轉正', text: '頂層的塊都對了，只差轉回正確的角度。', focus: layer(), parts: [{ label: '頂層轉正', moves: pll.before }] });
  }

  if (!isSolved(s)) throw new Error('CFOP 解法沒有解開');
  return done();
}

// ---------- 進階模擬：目前局面可能的下一步 ----------

const item = (title, moves, extra = {}) => ({ title, moves, count: countMoves(moves), ...extra });

/**
 * 分析目前局面（以底面的顏色當十字）並列出可能的下一步。
 * 回傳 { stage, cross, slots, bottom, colors: [{ color, distance }], groups: [{ title, items }] }
 */
export function options(state) {
  const info = stageOf(state);
  const bottom = colorOf(state[31]);
  const colors = [0, 3, 1, 4, 2, 5].map((color) => ({ color, distance: crossDistance(applyAll(state, rotationToBring(state, color, 'D'))) }));
  const groups = [];

  if (info.stage === 'cross') {
    const all = crossSolutions(state, { extra: 1, limit: 300 });
    const best = all[0].length;
    const shortest = all.filter((m) => m.length === best).slice(0, 5);
    const longer = all.filter((m) => m.length > best).slice(0, 3);
    groups.push({ title: `最短的十字（${best} 步）`, items: shortest.map((m, i) => item(`十字解法 ${i + 1}`, m)) });
    if (longer.length) groups.push({ title: `多一步、手感較順的十字`, items: longer.map((m, i) => item(`十字解法 ${shortest.length + i + 1}`, m)) });
  } else if (info.stage === 'f2l') {
    const list = SLOTS.filter((x) => !slotDone(state, x)).map((slot) => {
      const home = solvedLike(state);
      const ids = [home[slot.corner], home[slot.edge]];
      const name = pieceName(ids[1]).replace('邊塊', '');
      const items = pairSolutions(state, slot, { extra: 2, limit: 3 })
        .map((m, i) => item(`${name}組・解法 ${i + 1}`, m, { focus: ids.flatMap((id) => PIECE[id]) }));
      return { title: `${slot.name}洞：${name}組`, items };
    });
    list.sort((a, b) => a.items[0].count - b.items[0].count);
    groups.push(...list);
  } else if (info.stage === 'oll') {
    const hit = findOLL(state);
    groups.push({
      title: `OLL ${hit.case.no}「${hit.case.name}」`,
      ref: `oll/${hit.case.id}`,
      items: [hit.case.alg, ...hit.case.alt].map((alg, i) => ({ alg, i })).flatMap(({ alg, i }) => {
        const moves = parseAlg(alg);
        const before = AUF.find((u) => !findOLL(applyAll(state, [...u, ...moves])));
        return before ? [item(i ? `其他公式 ${i}` : '主要公式', [...before, ...moves], { alg, before })] : [];
      }),
    });
    const look = edgeLook(state);
    if (look) groups.push({ title: '分兩段做', items: [item(`先${look.name}`, [...look.before, ...parseAlg(look.alg)], { alg: look.alg, before: look.before })] });
  } else if (info.stage === 'pll') {
    const hit = findPLL(state);
    if (!hit.case) groups.push({ title: '只差轉正', items: [item('頂層轉正', hit.before)] });
    else {
      groups.push({
        title: hit.case.name,
        ref: `pll/${hit.case.id}`,
        note: hit.case.look,
        items: [hit.case.alg, ...hit.case.alt].flatMap((alg, i) => {
          const moves = parseAlg(alg);
          for (const before of AUF) for (const after of AUF) {
            if (isSolved(applyAll(state, [...before, ...moves, ...after]))) {
              return [item(i ? `其他公式 ${i}` : '主要公式', [...before, ...moves, ...after], { alg, before, after })];
            }
          }
          return [];
        }),
      });
      const look = cornerLook(state);
      if (look && look.case !== hit.case) {
        groups.push({ title: '分兩段做', items: [item(`先換角（${look.case.id}）`, [...look.before, ...parseAlg(look.case.alg)], { alg: look.case.alg, before: look.before })] });
      }
    }
  }
  return { ...info, bottom, colors, groups };
}

/**
 * 一次試算多組完整的 CFOP 解法：六種十字顏色 × 不同十字 × 最佳入洞順序。
 * 回傳依總步數排序的前 limit 組：{ color, total, parts: [{ name, moves, count }] }
 */
export function plans(state, { limit = 6, crossesPerColor = 4 } = {}) {
  if (isSolved(state)) return [];
  const out = [];
  for (let color = 0; color < 6; color++) {
    const turn = rotationToBring(state, color, 'D');
    const start = applyAll(state, turn);
    const seen = [];
    for (const cross of crossSolutions(start, { extra: 1, limit: crossesPerColor })) {
      let s = applyAll(start, cross);
      const parts = [{ name: '十字', moves: [...turn, ...cross] }];
      const f2l = [];
      for (const { moves } of bestPairOrder(s).seq) { f2l.push(moves); s = applyAll(s, moves); }
      f2l.forEach((moves, i) => parts.push({ name: `F2L ${i + 1}`, moves }));
      const oll = findOLL(s);
      if (oll) {
        const moves = [...oll.before, ...parseAlg(oll.case.alg)];
        parts.push({ name: `OLL ${oll.case.no}`, moves });
        s = applyAll(s, moves);
      }
      const pll = findPLL(s);
      if (pll) {
        const moves = pll.case ? [...pll.before, ...parseAlg(pll.case.alg), ...pll.after] : pll.before;
        parts.push({ name: pll.case ? `PLL ${pll.case.id}` : '轉正', moves });
        s = applyAll(s, moves);
      }
      if (!isSolved(s)) throw new Error('試算的解法沒有解開');
      const list = parts.map((p) => ({ ...p, count: countMoves(p.moves) }));
      seen.push({ color, total: list.reduce((n, p) => n + p.count, 0), parts: list });
    }
    // 每種顏色只留最好的兩組，清單才不會都是同一色
    out.push(...seen.sort((a, b) => a.total - b.total).slice(0, 2));
  }
  return out.sort((a, b) => a.total - b.total).slice(0, limit);
}
