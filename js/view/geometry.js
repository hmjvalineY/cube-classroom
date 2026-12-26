// 3D 用的小型數學與幾何工具：4×4 矩陣、圓角方塊、圓角貼紙、箭頭緞帶。

// ---------- 4×4 矩陣（以行為主，與 WebGL 相同） ----------

export function multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), k = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * k, -1, 0, 0, 2 * far * near * k, 0]);
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const normalize = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export function lookAt(eye, target, up) {
  const z = normalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const x = normalize(cross(up, z)), y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]);
}

/** 繞座標軸 axis（0/1/2）轉 angle 弧度 */
export function axisRotation(axis, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  if (axis === 0) return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  if (axis === 1) return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export const translation = ([x, y, z]) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const identity = () => translation([0, 0, 0]);

/** 由三個互相垂直的方向與位置組成矩陣 */
export const basis = (x, y, z, p) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...p, 1]);

export function transform(m, [x, y, z]) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
    w,
  ];
}

// ---------- 幾何形狀：每個頂點 6 個數（位置 xyz、法線 xyz） ----------

/** 圓角方塊：half 是半邊長，radius 是圓角半徑 */
export function roundedBox(half, radius, steps = 4) {
  const inner = half - radius;
  const line = [];
  for (let i = steps; i >= 0; i--) line.push(-(inner + radius * Math.tan((i / steps) * Math.PI / 4)));
  for (let i = 0; i <= steps; i++) line.push(inner + radius * Math.tan((i / steps) * Math.PI / 4));
  const verts = [], index = [];
  const frames = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
    [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  ];
  const clamp = (v) => Math.max(-inner, Math.min(inner, v));
  for (const [u, v, n] of frames) {
    const base = verts.length / 6, w = line.length;
    for (const b of line) {
      for (const a of line) {
        const p = [0, 1, 2].map((k) => u[k] * a + v[k] * b + n[k] * half);
        const core = p.map(clamp);
        const dir = normalize([p[0] - core[0], p[1] - core[1], p[2] - core[2]]);
        verts.push(core[0] + dir[0] * radius, core[1] + dir[1] * radius, core[2] + dir[2] * radius, ...dir);
      }
    }
    for (let y = 0; y < w - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const i = base + y * w + x;
        index.push(i, i + 1, i + w + 1, i, i + w + 1, i + w);
      }
    }
  }
  return { verts: new Float32Array(verts), index: new Uint16Array(index) };
}

/** 圓角貼紙：躺在 xy 平面、朝 +z，邊緣有圓滑的倒角 */
export function sticker(half, corner, height, bevel, steps = 6) {
  const outline = [];
  const c = half - corner;
  for (const [sx, sy, start] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i <= steps; i++) {
      const a = (start + i / steps) * Math.PI / 2;
      outline.push({ cx: sx * c, cy: sy * c, dx: Math.cos(a), dy: Math.sin(a) });
    }
  }
  const n = outline.length, verts = [], index = [];
  const rings = [[corner, 0, 0], [corner, height - bevel, 0]];
  for (let k = 1; k <= 3; k++) {
    const a = (k / 3) * Math.PI / 2;
    rings.push([corner - bevel * (1 - Math.cos(a)), height - bevel * (1 - Math.sin(a)), a]);
  }
  // 頂面略帶弧度的法線，反光會有柔和的漸層
  const pillow = (x, y) => normalize([x * 0.16, y * 0.16, 1]);
  rings.forEach(([r, z, tilt], k) => {
    for (const o of outline) {
      const x = o.cx + o.dx * r, y = o.cy + o.dy * r;
      const nrm = k === rings.length - 1 ? pillow(x, y) : [o.dx * Math.cos(tilt), o.dy * Math.cos(tilt), Math.sin(tilt)];
      verts.push(x, y, z, ...nrm);
    }
  });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = k * n;
      index.push(a + i, a + j, a + n + j, a + i, a + n + j, a + n + i);
    }
  }
  const center = verts.length / 6, top = (rings.length - 1) * n;
  verts.push(0, 0, height, 0, 0, 1);
  for (let i = 0; i < n; i++) index.push(center, top + i, top + ((i + 1) % n));
  return { verts: new Float32Array(verts), index: new Uint16Array(index) };
}

/**
 * 貼著方塊表面繞過一個稜的箭頭。
 * from、to：起點面與終點面的外法線；along：緞帶寬度方向的軸；center：在該軸上的位置。
 * heads：箭頭數（轉半圈用兩個）。每個頂點附帶沿路徑的進度，供流動光澤使用。
 */
export function ribbon({ from, to, along, center, half, head, heads = 1, lift = 0.13, grow = 0 }) {
  const H = 1.5 + lift, bend = 0.42, startAt = -1.12, endAt = 0.1;
  const path = [];
  const at = (a, b, na, nb) => path.push({ p: [0, 1, 2].map((k) => from[k] * a + to[k] * b), n: [0, 1, 2].map((k) => from[k] * na + to[k] * nb) });
  for (let i = 0; i <= 10; i++) at(H, startAt + (H - bend - startAt) * (i / 10), 1, 0);
  for (let i = 1; i <= 12; i++) {
    const t = (i / 12) * Math.PI / 2;
    at(H - bend + bend * Math.cos(t), H - bend + bend * Math.sin(t), Math.cos(t), Math.sin(t));
  }
  for (let i = 1; i <= 24; i++) at(H - bend + (endAt - H + bend) * (i / 24), H, 0, 1);

  const length = [0];
  for (let i = 1; i < path.length; i++) length.push(length[i - 1] + Math.hypot(...[0, 1, 2].map((k) => path[i].p[k] - path[i - 1].p[k])));
  const total = length[length.length - 1];
  const sample = (s) => {
    let i = 1;
    while (i < length.length - 1 && length[i] < s) i++;
    const f = Math.max(-0.5, Math.min(1.5, (s - length[i - 1]) / (length[i] - length[i - 1])));
    const mix = (a, b) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * f);
    return { p: mix(path[i - 1].p, path[i].p), n: normalize(mix(path[i - 1].n, path[i].n)) };
  };

  // 沿路徑的 [進度, 半寬]；箭頭處寬度突然變大再縮到 0
  const headLen = Math.min(0.95, head * 1.25);
  const profile = [];
  const shaftEnd = total - headLen * heads;
  for (let i = 0; i <= 26; i++) profile.push([(shaftEnd * i) / 26, half]);
  for (let h = 0; h < heads; h++) {
    const a = shaftEnd + headLen * h, tip = h === heads - 1 ? 0 : half * 0.35;
    for (let i = 0; i <= 8; i++) profile.push([a + (headLen * i) / 8, head + (tip - head) * (i / 8)]);
  }
  const verts = [], index = [];
  profile.forEach(([s, w], i) => {
    const first = i === 0, last = i === profile.length - 1;
    const { p, n } = sample(s + (first ? -grow : 0) + (last ? grow * 1.8 : 0));
    const width = w + grow * (last ? 0.2 : 1);
    for (const side of [-1, 1]) {
      const q = [0, 1, 2].map((k) => p[k] + along[k] * (center + side * width) - n[k] * grow * 0.25);
      verts.push(...q, s / total, 0, 0);
    }
    if (i) { const v = i * 2; index.push(v - 2, v - 1, v + 1, v - 2, v + 1, v); }
  });
  return { verts: new Float32Array(verts), index: new Uint16Array(index) };
}
