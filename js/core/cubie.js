// 以「塊」表示的狀態（角塊排列 cp、角塊方向 co、邊塊排列 ep、邊塊方向 eo），
// 以及隨機狀態的產生、手動填色的檢查。
import { CORNERS, EDGES, SOLVED, colorOf, apply } from './cube.js';

const CORNER_OF = new Map(); // 貼紙編號 → [角塊編號, 第幾張]
CORNERS.forEach((ids, j) => ids.forEach((id, k) => CORNER_OF.set(id, [j, k])));
const EDGE_OF = new Map();
EDGES.forEach((ids, j) => ids.forEach((id, k) => EDGE_OF.set(id, [j, k])));

/** 狀態（必須是白上綠前）→ { cp, co, ep, eo } */
export function toCubie(state) {
  const cp = new Uint8Array(8), co = new Uint8Array(8);
  const ep = new Uint8Array(12), eo = new Uint8Array(12);
  for (let i = 0; i < 8; i++) {
    for (let o = 0; o < 3; o++) {
      const [j, k] = CORNER_OF.get(state[CORNERS[i][o]]);
      if (k === 0) { cp[i] = j; co[i] = o; }
    }
  }
  for (let i = 0; i < 12; i++) {
    const [j, k] = EDGE_OF.get(state[EDGES[i][0]]);
    ep[i] = j;
    eo[i] = k;
  }
  return { cp, co, ep, eo };
}

/** { cp, co, ep, eo } → 狀態（白上綠前） */
export function fromCubie({ cp, co, ep, eo }) {
  const state = SOLVED.slice();
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) state[CORNERS[i][(n + co[i]) % 3]] = CORNERS[cp[i]][n];
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) state[EDGES[i][(n + eo[i]) % 2]] = EDGES[ep[i]][n];
  }
  return state;
}

/** 置換的奇偶性：0 偶、1 奇 */
export function parity(perm) {
  let p = 0;
  for (let i = 0; i < perm.length; i++) for (let j = 0; j < i; j++) if (perm[j] > perm[i]) p ^= 1;
  return p;
}

// ---------- 隨機狀態 ----------

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const range = (n) => Array.from({ length: n }, (_, i) => i);

/**
 * 產生隨機狀態，只打亂指定的塊，其餘保持完成。
 * corners / edges：可以互換位置的塊（預設全部）；twist / flip：是否打亂方向。
 */
export function randomCubie({ corners = range(8), edges = range(12), twist = true, flip = true, rng = Math.random } = {}) {
  const cp = Uint8Array.from(range(8)), co = new Uint8Array(8);
  const ep = Uint8Array.from(range(12)), eo = new Uint8Array(12);
  shuffle(corners, rng).forEach((piece, k) => { cp[corners[k]] = piece; });
  shuffle(edges, rng).forEach((piece, k) => { ep[edges[k]] = piece; });
  // 角塊與邊塊的奇偶性必須相同，否則實際的方塊轉不出這個狀態
  if (parity(cp) !== parity(ep)) {
    if (edges.length >= 2) [ep[edges[0]], ep[edges[1]]] = [ep[edges[1]], ep[edges[0]]];
    else [cp[corners[0]], cp[corners[1]]] = [cp[corners[1]], cp[corners[0]]];
  }
  if (twist && corners.length > 1) {
    let sum = 0;
    corners.slice(1).forEach((i) => { co[i] = Math.floor(rng() * 3); sum += co[i]; });
    co[corners[0]] = (3 - (sum % 3)) % 3;
  }
  if (flip && edges.length > 1) {
    let sum = 0;
    edges.slice(1).forEach((i) => { eo[i] = Math.floor(rng() * 2); sum += eo[i]; });
    eo[edges[0]] = sum % 2;
  }
  return { cp, co, ep, eo };
}

const D_CORNERS = [4, 5, 6, 7], D_EDGES = [4, 5, 6, 7], MID_EDGES = [8, 9, 10, 11];

// 各種練習狀態。這裡的「黃面」在標準拿法是 D 面，所以要留到最後的一層是 D 層；
// 產生後再整顆翻成黃色朝上（z2）。
const KINDS = {
  full: { spec: {}, yellowUp: false },
  corners: { spec: { edges: [...D_EDGES, ...MID_EDGES] } },               // 白十字已完成
  middle: { spec: { corners: D_CORNERS, edges: [...D_EDGES, ...MID_EDGES] } }, // 第一層已完成
  lastLayer: { spec: { corners: D_CORNERS, edges: D_EDGES } },             // 前兩層已完成
  yellowFace: { spec: { corners: D_CORNERS, edges: D_EDGES, flip: false } }, // 黃十字已完成
  permute: { spec: { corners: D_CORNERS, edges: D_EDGES, flip: false, twist: false } }, // 黃面已完成
  edgesOnly: { spec: { corners: [], edges: D_EDGES, flip: false, twist: false } }, // 只剩頂層邊塊
};

/** 產生指定類型的練習狀態；除了 full，其餘都是黃色朝上、綠色朝前。 */
export function randomState(kind = 'full', rng = Math.random) {
  const { spec, yellowUp = true } = KINDS[kind];
  const base = yellowUp ? apply(SOLVED, 'z2') : SOLVED;
  for (;;) {
    const s = fromCubie(randomCubie({ ...spec, rng }));
    const state = yellowUp ? apply(s, 'z2') : s;
    // 避免剛好抽到已完成的題目
    let diff = 0;
    for (let i = 0; i < 54; i++) if (colorOf(state[i]) !== colorOf(base[i])) diff++;
    if (diff) return state;
  }
}

// ---------- 手動填色 ----------

const COLOR_NAME = ['白', '紅', '綠', '黃', '橘', '藍'];

/**
 * 由 54 格顏色還原狀態（白上綠前）。
 * 成功回傳 { state }；失敗回傳 { error: 中文說明, bad: [有問題的位置] }。
 */
export function stateFromColors(colors) {
  const count = new Array(6).fill(0);
  const empty = [];
  colors.forEach((c, i) => { if (c == null) empty.push(i); else count[c]++; });
  if (empty.length) return { error: `還有 ${empty.length} 格沒有填顏色。`, bad: empty };
  const over = count.findIndex((n) => n > 9);
  if (over >= 0) {
    const under = count.findIndex((n) => n < 9);
    return { error: `${COLOR_NAME[over]}色有 ${count[over]} 格、${COLOR_NAME[under]}色只有 ${count[under]} 格，每種顏色都應該是 9 格。`, bad: [] };
  }

  const cp = new Uint8Array(8), co = new Uint8Array(8);
  const ep = new Uint8Array(12), eo = new Uint8Array(12);
  const seenC = new Map(), seenE = new Map();
  for (let i = 0; i < 8; i++) {
    const got = CORNERS[i].map((p) => colors[p]);
    let hit = -1;
    for (let j = 0; j < 8 && hit < 0; j++) {
      const want = CORNERS[j].map(colorOf);
      for (let o = 0; o < 3; o++) {
        if (want.every((c, n) => got[(n + o) % 3] === c)) { hit = j; cp[i] = j; co[i] = o; break; }
      }
    }
    if (hit < 0) return { error: `沒有「${got.map((c) => COLOR_NAME[c]).join('')}」這種角塊，請檢查標示的三格。`, bad: CORNERS[i] };
    if (seenC.has(hit)) return { error: `「${got.map((c) => COLOR_NAME[c]).join('')}」角塊出現了兩次。`, bad: [...CORNERS[i], ...CORNERS[seenC.get(hit)]] };
    seenC.set(hit, i);
  }
  for (let i = 0; i < 12; i++) {
    const got = EDGES[i].map((p) => colors[p]);
    let hit = -1;
    for (let j = 0; j < 12 && hit < 0; j++) {
      const want = EDGES[j].map(colorOf);
      for (let o = 0; o < 2; o++) {
        if (want.every((c, n) => got[(n + o) % 2] === c)) { hit = j; ep[i] = j; eo[i] = o; break; }
      }
    }
    if (hit < 0) return { error: `沒有「${got.map((c) => COLOR_NAME[c]).join('')}」這種邊塊，請檢查標示的兩格。`, bad: EDGES[i] };
    if (seenE.has(hit)) return { error: `「${got.map((c) => COLOR_NAME[c]).join('')}」邊塊出現了兩次。`, bad: [...EDGES[i], ...EDGES[seenE.get(hit)]] };
    seenE.set(hit, i);
  }

  if (co.reduce((a, b) => a + b, 0) % 3) return { error: '顏色都對，但有一個角塊被扭轉了，正常轉動到不了這個狀態。請再對一次角塊；如果確定沒填錯，就是方塊曾被拆開或扭過角。', bad: [] };
  if (eo.reduce((a, b) => a + b, 0) % 2) return { error: '顏色都對，但有一個邊塊裝反了，正常轉動到不了這個狀態。請再對一次邊塊；如果確定沒填錯，就是方塊曾被拆開重裝。', bad: [] };
  if (parity(cp) !== parity(ep)) return { error: '顏色都對，但有兩塊的位置互換了，正常轉動到不了這個狀態。請再檢查一次；如果確定沒填錯，就是方塊曾被拆開重裝。', bad: [] };
  return { state: fromCubie({ cp, co, ep, eo }) };
}
