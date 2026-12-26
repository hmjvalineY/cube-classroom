// 電腦短解：Kociemba 兩階段演算法。
//
// 第一階段把方塊帶進子群 <U, D, R2, L2, F2, B2>：角塊方向、邊塊方向都正確，
// 且中層四個邊塊都在中層。第二階段只用子群內的轉法還原。
// 同時搜尋 6 種等價寫法（3 種旋轉 × 是否取反向），能更快找到更短的解。
// 得到的是「很短」的解（多半 19–21 步），不保證是理論最短。
import { SOLVED, FACES, FACELETS, apply, applyAll, isSolved, faceletAt, invert, normalize } from '../core/cube.js';
import { toCubie } from '../core/cubie.js';

const MOVES = FACES.flatMap((f) => [f, `${f}2`, `${f}'`]); // 編號 = 面 × 3 + (0 順轉, 1 轉半圈, 2 逆轉)
const PHASE2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];          // U U2 U' D D2 D' R2 L2 F2 B2
const N2 = PHASE2.length;

const TWIST = 2187, FLIP = 2048, SLICE = 495, P8 = 40320, P4 = 24;

const moveCubies = MOVES.map((m) => toCubie(apply(SOLVED, m)));

const newCubie = () => ({ cp: new Uint8Array(8), co: new Uint8Array(8), ep: new Uint8Array(12), eo: new Uint8Array(12) });

function mulCorners(a, b, out) {
  for (let i = 0; i < 8; i++) {
    out.cp[i] = a.cp[b.cp[i]];
    out.co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
}
function mulEdges(a, b, out) {
  for (let i = 0; i < 12; i++) {
    out.ep[i] = a.ep[b.ep[i]];
    out.eo[i] = a.eo[b.ep[i]] ^ b.eo[i];
  }
}

// ---------- 座標 ----------

const getTwist = (co) => { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; };
function setTwist(co, v) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; sum += co[i]; v = (v / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
}
const getFlip = (eo) => { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + eo[i]; return v; };
function setFlip(eo, v) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v & 1; sum += eo[i]; v >>= 1; }
  eo[11] = sum & 1;
}

const CNK = Array.from({ length: 13 }, () => new Array(13).fill(0));
for (let n = 0; n <= 12; n++) { CNK[n][0] = 1; for (let k = 1; k <= n; k++) CNK[n][k] = CNK[n - 1][k - 1] + (k <= n - 1 ? CNK[n - 1][k] : 0); }

/** 中層四個邊塊（編號 8–11）所在位置的組合編號；都在中層時是 0。 */
function getSlice(ep) {
  let a = 0, x = 0;
  for (let j = 11; j >= 0; j--) if (ep[j] >= 8) { a += CNK[11 - j][x + 1]; x++; }
  return a;
}

function rankPerm(p, from, n) {
  let r = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (p[from + j] < p[from + i]) c++;
    r = r * (n - i) + c;
  }
  return r;
}
function unrankPerm(p, from, n, r, base) {
  const digits = [];
  for (let i = 1; i <= n; i++) { digits.push(r % i); r = (r / i) | 0; }
  digits.reverse();
  const pool = Array.from({ length: n }, (_, i) => i + base);
  for (let i = 0; i < n; i++) p[from + i] = pool.splice(digits[i], 1)[0];
}

// ---------- 轉移表與剪枝表（第一次使用時建立，約 1 秒內） ----------

let T = null;

function prune(nA, nB, moveA, moveB, nMoves) {
  const dist = new Int8Array(nA * nB).fill(-1);
  dist[0] = 0;
  let filled = 1;
  for (let depth = 0; filled < dist.length; depth++) {
    const before = filled;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] !== depth) continue;
      const a = (i / nB) | 0, b = i - a * nB;
      for (let m = 0; m < nMoves; m++) {
        const j = moveA[a * nMoves + m] * nB + moveB[b * nMoves + m];
        if (dist[j] < 0) { dist[j] = depth + 1; filled++; }
      }
    }
    if (filled === before) throw new Error('剪枝表建立失敗');
  }
  return dist;
}

export function initTables() {
  if (T) return T;
  const c = newCubie(), r = newCubie();
  for (let i = 0; i < 8; i++) c.cp[i] = i;
  for (let i = 0; i < 12; i++) c.ep[i] = i;

  const twist = new Uint16Array(TWIST * 18), flip = new Uint16Array(FLIP * 18), slice = new Uint16Array(SLICE * 18);
  for (let v = 0; v < TWIST; v++) {
    setTwist(c.co, v);
    for (let m = 0; m < 18; m++) { mulCorners(c, moveCubies[m], r); twist[v * 18 + m] = getTwist(r.co); }
  }
  for (let v = 0; v < FLIP; v++) {
    setFlip(c.eo, v);
    for (let m = 0; m < 18; m++) { mulEdges(c, moveCubies[m], r); flip[v * 18 + m] = getFlip(r.eo); }
  }
  c.eo.fill(0); c.co.fill(0);
  for (let mask = 0; mask < 4096; mask++) {
    let bits = 0;
    for (let i = 0; i < 12; i++) bits += (mask >> i) & 1;
    if (bits !== 4) continue;
    let a = 8, b = 0;
    for (let i = 0; i < 12; i++) c.ep[i] = (mask >> i) & 1 ? a++ : b++;
    const v = getSlice(c.ep);
    for (let m = 0; m < 18; m++) { mulEdges(c, moveCubies[m], r); slice[v * 18 + m] = getSlice(r.ep); }
  }

  const cperm = new Uint16Array(P8 * N2), uperm = new Uint16Array(P8 * N2), sperm = new Uint16Array(P4 * N2);
  for (let i = 8; i < 12; i++) c.ep[i] = i;
  for (let v = 0; v < P8; v++) {
    unrankPerm(c.cp, 0, 8, v, 0);
    unrankPerm(c.ep, 0, 8, v, 0);
    for (let m = 0; m < N2; m++) {
      const mv = moveCubies[PHASE2[m]];
      for (let i = 0; i < 8; i++) { r.cp[i] = c.cp[mv.cp[i]]; r.ep[i] = c.ep[mv.ep[i]]; }
      cperm[v * N2 + m] = rankPerm(r.cp, 0, 8);
      uperm[v * N2 + m] = rankPerm(r.ep, 0, 8);
    }
  }
  for (let i = 0; i < 8; i++) c.ep[i] = i;
  for (let v = 0; v < P4; v++) {
    unrankPerm(c.ep, 8, 4, v, 8);
    for (let m = 0; m < N2; m++) { mulEdges(c, moveCubies[PHASE2[m]], r); sperm[v * N2 + m] = rankPerm(r.ep, 8, 4); }
  }

  T = {
    twist, flip, slice, cperm, uperm, sperm,
    pTwist: prune(SLICE, TWIST, slice, twist, 18),
    pFlip: prune(SLICE, FLIP, slice, flip, 18),
    pCorner: prune(P4, P8, sperm, cperm, N2),
    pEdge: prune(P4, P8, sperm, uperm, N2),
  };
  return T;
}

// ---------- 等價寫法 ----------

// 繞 URF–DBL 對角線轉 120 度：U→R→F→U、D→L→B→D
const spin = ([x, y, z]) => [y, z, x];
const SPIN = FACELETS.map((f) => faceletAt(spin(f.pos), spin(f.n)));
const spinState = (s) => { const out = new Uint8Array(54); for (let i = 0; i < 54; i++) out[SPIN[i]] = SPIN[s[i]]; return out; };
const inverseState = (s) => { const out = new Uint8Array(54); for (let i = 0; i < 54; i++) out[s[i]] = i; return out; };
const SPIN_FACE = FACES.map((_, f) => (SPIN[f * 9 + 4] / 9) | 0);
const UNSPIN_FACE = SPIN_FACE.map((_, f) => SPIN_FACE.indexOf(f));

const now = () => performance.now();

/**
 * 求解。回傳轉法陣列（以目前的拿法為準），時間內找不到回傳 null。
 * timeMs：找到第一組解之後，最多再花多少時間找更短的。
 */
export function solveTwoPhase(input, { maxLength = 23, timeMs = 500, goodEnough = 0 } = {}) {
  if (isSolved(input)) return [];
  initTables();
  const { state, face } = normalize(input);

  const variants = [];
  for (let v = 0, s = state; v < 3; v++, s = spinState(s)) {
    for (const inverse of [false, true]) {
      const c = toCubie(inverse ? inverseState(s) : s);
      variants.push({ spin: v, inverse, c, twist: getTwist(c.co), flip: getFlip(c.eo), slice: getSlice(c.ep) });
    }
  }

  const path = new Int8Array(40);
  const work = [newCubie(), newCubie()];
  let best = null, limit = maxLength, nodes = 0, stop = false;
  const deadline = now() + timeMs;

  const h1 = (tw, fl, sl) => Math.max(T.pTwist[sl * TWIST + tw], T.pFlip[sl * FLIP + fl]);
  const tick = () => { if ((++nodes & 4095) === 0 && best && now() > deadline) stop = true; };
  // 同一面不連轉；對面兩面只允許一種先後順序
  const redundant = (f, last) => last >= 0 && (f === last || f + 3 === last);

  function phase2(variant, d1) {
    let a = work[0], b = work[1];
    a.cp.set(variant.c.cp); a.co.set(variant.c.co); a.ep.set(variant.c.ep); a.eo.set(variant.c.eo);
    for (let i = 0; i < d1; i++) {
      mulCorners(a, moveCubies[path[i]], b);
      mulEdges(a, moveCubies[path[i]], b);
      [a, b] = [b, a];
    }
    const cp = rankPerm(a.cp, 0, 8), sp = rankPerm(a.ep, 8, 4), up = rankPerm(a.ep, 0, 8);
    const h = Math.max(T.pCorner[sp * P8 + cp], T.pEdge[sp * P8 + up]);
    const top = Math.min(10, limit - d1);
    for (let d2 = h; d2 <= top && !stop; d2++) {
      if (dfs2(cp, up, sp, d2, d1, d1 ? (path[d1 - 1] / 3) | 0 : -1)) { record(variant, d1 + d2); return; }
    }
  }

  function dfs2(cp, up, sp, left, n, last) {
    if (left === 0) return cp === 0 && up === 0 && sp === 0;
    tick();
    for (let m = 0; m < N2; m++) {
      const mv = PHASE2[m], f = (mv / 3) | 0;
      if (redundant(f, last)) continue;
      const c2 = T.cperm[cp * N2 + m], u2 = T.uperm[up * N2 + m], s2 = T.sperm[sp * N2 + m];
      if (Math.max(T.pCorner[s2 * P8 + c2], T.pEdge[s2 * P8 + u2]) >= left) continue;
      path[n] = mv;
      if (dfs2(c2, u2, s2, left - 1, n + 1, f)) return true;
      if (stop) return false;
    }
    return false;
  }

  function dfs1(variant, tw, fl, sl, left, n, last) {
    if (left === 0) {
      // 最後一步若屬於第二階段的轉法，較短的第一階段已經找過了
      if (n && PHASE2.includes(path[n - 1])) return;
      phase2(variant, n);
      return;
    }
    tick();
    for (let f = 0; f < 6; f++) {
      if (redundant(f, last)) continue;
      for (let p = 0; p < 3; p++) {
        const m = f * 3 + p;
        const t2 = T.twist[tw * 18 + m], f2 = T.flip[fl * 18 + m], s2 = T.slice[sl * 18 + m];
        if (h1(t2, f2, s2) >= left) continue;
        path[n] = m;
        dfs1(variant, t2, f2, s2, left - 1, n + 1, f);
        if (stop || n + left > limit) return;
      }
    }
  }

  function record(variant, length) {
    let moves = Array.from(path.subarray(0, length), (m) => MOVES[m]);
    if (variant.inverse) moves = invert(moves);
    for (let k = 0; k < variant.spin; k++) moves = moves.map((m) => FACES[UNSPIN_FACE[FACES.indexOf(m[0])]] + m.slice(1));
    best = moves;
    limit = length - 1;
    if (length <= goodEnough || now() > deadline) stop = true;
  }

  for (let d1 = 0; d1 <= limit && !stop; d1++) {
    for (const v of variants) {
      if (h1(v.twist, v.flip, v.slice) <= d1) dfs1(v, v.twist, v.flip, v.slice, d1, 0, -1);
      if (stop || d1 > limit) break;
    }
  }
  if (!best) return null;
  const moves = best.map((m) => face(m[0]) + m.slice(1));
  if (!isSolved(applyAll(input, moves))) throw new Error('解法驗證失敗');
  return moves;
}
