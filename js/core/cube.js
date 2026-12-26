// 方塊核心：54 張貼紙的幾何位置、所有轉法、公式的解析與化簡。
//
// 座標系：x 向右、y 向上、z 朝向自己。
// 面的順序是 U R F D L B，每面 9 張，編號方式與 Kociemba 的 facelet 編號相同。
// 狀態是長度 54 的 Uint8Array：state[位置] = 貼紙編號。
// 貼紙編號就是它在「完成、白上綠前」時的位置，所以可以同時知道顏色與屬於哪一塊。
//
// 所有轉法（含中層、雙層、整顆翻轉）都由幾何旋轉算出來，沒有手打的對照表。

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
export const FACE_INDEX = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };
export const NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

// 顏色編號 = 完成狀態時所在的面：白上、紅右、綠前、黃下、橘左、藍後
export const WHITE = 0, RED = 1, GREEN = 2, YELLOW = 3, ORANGE = 4, BLUE = 5;

const PLACE = [
  (r, c) => [c - 1, 1, r - 1],
  (r, c) => [1, 1 - r, 1 - c],
  (r, c) => [c - 1, 1 - r, 1],
  (r, c) => [c - 1, -1, 1 - r],
  (r, c) => [-1, 1 - r, c - 1],
  (r, c) => [1 - c, 1 - r, -1],
];

const keyOf = (p, n) => `${p[0]},${p[1]},${p[2]}|${n[0]},${n[1]},${n[2]}`;

/** 54 張貼紙的位置資料：{ i, face, faceIndex, row, col, pos, n } */
export const FACELETS = [];
const FACELET_AT = new Map();
FACES.forEach((face, faceIndex) => {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const f = { i: FACELETS.length, face, faceIndex, row, col, pos: PLACE[faceIndex](row, col), n: NORMALS[faceIndex] };
      FACELETS.push(f);
      FACELET_AT.set(keyOf(f.pos, f.n), f.i);
    }
  }
});

export const faceletAt = (pos, n) => FACELET_AT.get(keyOf(pos, n));

// 每個轉法：[軸, 影響的層, 方向]。方向 -1 表示繞正軸轉 -90 度（從該面外側看是順時針）。
const DEF = {
  U: [1, [1], -1], D: [1, [-1], 1],
  R: [0, [1], -1], L: [0, [-1], 1],
  F: [2, [1], -1], B: [2, [-1], 1],
  M: [0, [0], 1], E: [1, [0], 1], S: [2, [0], -1],
  u: [1, [0, 1], -1], d: [1, [-1, 0], 1],
  r: [0, [0, 1], -1], l: [0, [-1, 0], 1],
  f: [2, [0, 1], -1], b: [2, [-1, 0], 1],
  x: [0, [-1, 0, 1], -1], y: [1, [-1, 0, 1], -1], z: [2, [-1, 0, 1], -1],
};

export const isRotation = (move) => 'xyz'.includes(move[0]);
export const isWide = (move) => 'urfdlb'.includes(move[0]);
export const isSlice = (move) => 'MES'.includes(move[0]);

const SUFFIX = ['', '', '2', "'"];

/** 把字母與次數組成標準寫法；轉滿一圈回傳 null。 */
export function makeMove(base, amount) {
  const a = ((amount % 4) + 4) % 4;
  return a === 0 ? null : base + SUFFIX[a];
}

const parsed = new Map();

/** 'R2' → { name, base, amount(1–3), axis, layers, quarter }；quarter 是繞正軸的帶號 90 度次數。 */
export function parseMove(name) {
  let m = parsed.get(name);
  if (m) return m;
  const base = name[0];
  const def = DEF[base];
  if (!def) throw new Error(`看不懂的轉法「${name}」`);
  const suffix = name.slice(1);
  const amount = suffix === '' ? 1 : suffix === '2' ? 2 : suffix === "'" ? 3 : 0;
  if (!amount) throw new Error(`看不懂的轉法「${name}」`);
  const [axis, layers, dir] = def;
  m = { name, base, amount, axis, layers, quarter: amount === 3 ? -dir : dir * amount };
  parsed.set(name, m);
  return m;
}

/** 由軸、層、帶號 90 度次數反推轉法名稱（拖曳轉動時用）。 */
export function moveFromTurn(axis, layer, quarter) {
  const base = [['L', 'M', 'R'], ['D', 'E', 'U'], ['B', 'S', 'F']][axis][layer + 1];
  return makeMove(base, quarter * DEF[base][2]);
}

/** 繞正軸轉 90 度 × q 次 */
export function rotateVec(v, axis, q) {
  let [x, y, z] = v;
  for (let k = ((q % 4) + 4) % 4; k > 0; k--) {
    if (axis === 0) [y, z] = [-z, y];
    else if (axis === 1) [x, z] = [z, -x];
    else [x, y] = [-y, x];
  }
  return [x + 0, y + 0, z + 0];
}

const perms = new Map();

/** 轉法對應的 54 置換：新狀態[i] = 舊狀態[perm[i]] */
export function movePerm(name) {
  let perm = perms.get(name);
  if (perm) return perm;
  const { axis, layers, quarter } = parseMove(name);
  perm = new Uint8Array(54);
  for (const f of FACELETS) {
    if (layers.includes(f.pos[axis])) {
      perm[faceletAt(rotateVec(f.pos, axis, quarter), rotateVec(f.n, axis, quarter))] = f.i;
    } else {
      perm[f.i] = f.i;
    }
  }
  perms.set(name, perm);
  return perm;
}

export const SOLVED = Uint8Array.from({ length: 54 }, (_, i) => i);
export const colorOf = (id) => (id / 9) | 0;

export function apply(state, move) {
  const perm = movePerm(move);
  const out = new Uint8Array(54);
  for (let i = 0; i < 54; i++) out[i] = state[perm[i]];
  return out;
}

export const applyAll = (state, moves) => moves.reduce(apply, state);

export function sameState(a, b) {
  for (let i = 0; i < 54; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** 六面各自同色就算完成（整顆怎麼拿都可以） */
export function isSolved(state) {
  for (let f = 0; f < 6; f++) {
    const c = colorOf(state[f * 9 + 4]);
    for (let i = 0; i < 9; i++) if (colorOf(state[f * 9 + i]) !== c) return false;
  }
  return true;
}

/** 六面中心的顏色，順序 U R F D L B */
export const centersOf = (state) => FACES.map((_, f) => colorOf(state[f * 9 + 4]));

// ---------- 整顆方塊的 24 種拿法 ----------

const ORIENTATIONS = new Map(); // 中心顏色字串 → { moves, state }
{
  const start = { moves: [], state: SOLVED };
  ORIENTATIONS.set(centersOf(SOLVED).join(''), start);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    for (const m of ['y', "y'", 'y2', 'x', "x'", 'x2', 'z', "z'", 'z2']) {
      const state = apply(cur.state, m);
      const key = centersOf(state).join('');
      if (!ORIENTATIONS.has(key)) {
        const next = { moves: [...cur.moves, m], state };
        ORIENTATIONS.set(key, next);
        queue.push(next);
      }
    }
  }
}
export const ALL_ORIENTATIONS = [...ORIENTATIONS.values()];

/** 與 state 拿法相同的完成狀態 */
export const solvedLike = (state) => ORIENTATIONS.get(centersOf(state).join('')).state;

/** 指定頂面與前面顏色的完成狀態 */
export function solvedWith(up, front) {
  return ALL_ORIENTATIONS.find((o) => colorOf(o.state[4]) === up && colorOf(o.state[22]) === front).state;
}

/** 某張貼紙（用編號）在目前拿法下應該回到的位置 */
export const homeOf = (id, state) => solvedLike(state).indexOf(id);

/** 把某顏色的中心轉到 U 或 D 需要的整顆翻轉 */
export function rotationToBring(state, color, face) {
  const at = FACES[centersOf(state).indexOf(color)];
  const toU = { U: [], D: ['z2'], F: ['x'], B: ["x'"], L: ['z'], R: ["z'"] };
  const toD = { D: [], U: ['z2'], F: ["x'"], B: ['x'], L: ["z'"], R: ['z'] };
  return (face === 'U' ? toU : toD)[at];
}

/** 把狀態轉回「白上綠前」。face(X) 可把標準拿法的面名換回目前拿法的面名。 */
export function normalize(state) {
  if (state[4] === 4 && state[22] === 22) return { state, face: (f) => f };
  for (const o of ALL_ORIENTATIONS) {
    const s = applyAll(state, o.moves);
    if (s[4] === 4 && s[22] === 22) {
      return { state: s, face: (f) => FACES[(state.indexOf(FACE_INDEX[f] * 9 + 4) / 9) | 0] };
    }
  }
  throw new Error('中心塊的排列不正確');
}

// ---------- 角塊與邊塊 ----------
// 每塊的貼紙順序：先上下面（邊塊在中層時先前後面），其餘依順時針。

export const CORNERS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
export const EDGES = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];

/** 每張貼紙所屬那一塊的所有貼紙（位置與編號通用） */
export const PIECE = FACELETS.map((f) => FACELETS.filter((g) => String(g.pos) === String(f.pos)).map((g) => g.i));

/** 這一塊是否在正確位置且方向正確 */
export const isHome = (state, id) => {
  const home = solvedLike(state);
  return PIECE[id].every((s) => state[home.indexOf(s)] === s);
};

// ---------- 公式字串 ----------

/**
 * 解析公式：支援 U R F D L B、小寫或 w 的雙層、M E S、x y z、' 與 2、
 * 括號重複 (R U R' U')3、換位子 [A, B] 與共軛 [A: B]。
 * 回傳攤平後的轉法陣列；看不懂時丟出帶中文說明的錯誤。
 */
export function parseAlg(text) {
  const src = String(text)
    .replace(/[’‘′`´＇]/g, "'")
    .replace(/[（【]/g, '(').replace(/[）】]/g, ')')
    .replace(/[，]/g, ',').replace(/[：]/g, ':')
    .replace(/[×＊]/g, '*');
  let i = 0;
  const skip = () => { while (i < src.length && /[\s.\-_·]/.test(src[i])) i++; };

  // 括號後的重複次數：(…)2、(…) 2、(…)*2、(…)x2。
  // 有空格的「(…) x2」視為整顆翻轉 x2，不是重複。
  function count() {
    const m = /^x(\d+)/.exec(src.slice(i)) || /^\s*[*^]?\s*(\d+)/.exec(src.slice(i));
    if (!m) return 1;
    i += m[0].length;
    return Math.min(24, Number(m[1]));
  }

  function sequence(end) {
    const out = [];
    for (;;) {
      skip();
      if (i >= src.length) {
        if (end) throw new Error(`括號沒有收尾，少了「${end[end.length - 1]}」`);
        return out;
      }
      const ch = src[i];
      if (end && end.includes(ch)) return out;
      if (ch === '(') {
        i++;
        const inner = sequence(')');
        i++;
        let inverse = false;
        if (src[i] === "'") { inverse = true; i++; }
        const n = count();
        const body = inverse ? invert(inner) : inner;
        for (let k = 0; k < n; k++) out.push(...body);
        continue;
      }
      if (ch === '[') {
        i++;
        const a = sequence(',:');
        const op = src[i++];
        const b = sequence(']');
        i++;
        const body = op === ',' ? [...a, ...b, ...invert(a), ...invert(b)] : [...a, ...b, ...invert(a)];
        const n = count();
        for (let k = 0; k < n; k++) out.push(...body);
        continue;
      }
      if (!DEF[ch]) throw new Error(`第 ${i + 1} 個字「${ch}」不是轉法代號`);
      i++;
      let base = ch;
      if (src[i] === 'w' || src[i] === 'W') {
        if (!'URFDLB'.includes(ch)) throw new Error(`「${ch}w」不是有效的轉法`);
        base = ch.toLowerCase();
        i++;
      }
      let amount = 1, prime = false;
      if (src[i] === "'") { prime = true; i++; }
      const d = /^\d+/.exec(src.slice(i));
      if (d) { amount = Number(d[0]); i += d[0].length; }
      if (src[i] === "'") { prime = true; i++; }
      const move = makeMove(base, prime ? -amount : amount);
      if (move) out.push(move);
    }
  }

  const out = sequence('');
  if (out.length > 400) throw new Error('公式太長了（上限 400 步）');
  return out;
}

/** 依最外層括號切段，供畫面分組顯示：[{ moves, grouped }] */
export function parseGroups(text) {
  const groups = [];
  const re = /\(([^()]*)\)\s*(\d*)|([^()]+)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1] !== undefined) {
      const moves = parseAlg(m[1]);
      for (let k = 0; k < (Number(m[2]) || 1); k++) groups.push({ moves: [...moves], grouped: true });
    } else if (m[3].trim()) {
      const moves = parseAlg(m[3]);
      if (moves.length) groups.push({ moves, grouped: false });
    }
  }
  return groups;
}

export const invertMove = (move) => makeMove(move[0], -parseMove(move).amount);
export const invert = (moves) => moves.map(invertMove).reverse();
export const algText = (moves) => moves.join(' ');

/** 合併相鄰的同面轉動（中間隔著同軸的對面也會合併），例如 R L R → R2 L */
export function simplify(moves) {
  const out = [];
  for (const move of moves) {
    const { base, axis, amount } = parseMove(move);
    let j = out.length - 1;
    let merged = false;
    while (j >= 0 && parseMove(out[j]).axis === axis) {
      if (out[j][0] === base) {
        const next = makeMove(base, parseMove(out[j]).amount + amount);
        if (next) out[j] = next;
        else out.splice(j, 1);
        merged = true;
        break;
      }
      j--;
    }
    if (!merged) out.push(move);
  }
  return out.length === moves.length ? out : simplify(out);
}

/** 步數：整顆翻轉不算，其餘每個代號算一步 */
export const countMoves = (moves) => moves.reduce((n, m) => n + (isRotation(m) ? 0 : 1), 0);
