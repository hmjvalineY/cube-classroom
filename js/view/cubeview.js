// 3D 魔術方塊：WebGL2 渲染、轉動動畫、直接拖曳轉層、轉動視角、箭頭與重點標示。
//
// 畫面完全由「狀態陣列」決定：每張貼紙都畫在固定位置上，轉動時只把該層暫時旋轉，
// 轉完才更新狀態，所以不會有累積誤差，也不會和解題邏輯不同步。
import { FACELETS, NORMALS, SOLVED, apply, colorOf, homeOf, moveFromTurn, parseMove } from '../core/cube.js';
import { axisRotation, basis, cross, dot, identity, lookAt, multiply, normalize, perspective, ribbon, roundedBox, sticker, transform, translation } from './geometry.js';

const VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
uniform mat4 uProj, uView, uModel;
out vec3 vN; out vec3 vP; out vec2 vL;
void main() {
  vec4 p = uView * uModel * vec4(aPos, 1.0);
  vP = p.xyz;
  vN = mat3(uView) * mat3(uModel) * aNrm;
  vL = aPos.xy;
  gl_Position = uProj * p;
}`;

// 光源固定在視角上：轉到哪一面都看得清楚顏色
const FRAG = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vP; in vec2 vL;
uniform vec3 uColor, uRing;
uniform float uGloss, uDim, uRingAmt, uHalf;
out vec4 outColor;

vec3 studio(vec3 r) {
  float sky = smoothstep(-0.25, 1.0, r.y);
  float box = smoothstep(0.42, 0.72, r.y) * smoothstep(-0.95, -0.35, r.x) * (1.0 - smoothstep(0.25, 0.85, r.x));
  float strip = smoothstep(0.62, 0.86, -r.x) * smoothstep(-0.5, 0.1, r.y);
  return vec3(0.10, 0.12, 0.14) + vec3(0.42, 0.46, 0.50) * sky + vec3(1.0, 0.98, 0.94) * box * 1.5 + vec3(0.7, 0.8, 0.9) * strip * 0.6;
}

void main() {
  vec3 N = normalize(vN), V = normalize(-vP);
  float key = max(dot(N, normalize(vec3(-0.30, 0.78, 0.58))), 0.0);
  float fill = max(dot(N, normalize(vec3(0.80, 0.10, 0.62))), 0.0);
  float front = max(N.z, 0.0);
  vec3 light = mix(vec3(0.30, 0.31, 0.34), vec3(0.42, 0.44, 0.46), N.y * 0.5 + 0.5)
             + vec3(1.0, 0.98, 0.95) * key * 0.50 + vec3(0.92, 0.95, 1.0) * fill * 0.20 + vec3(0.18) * front;
  vec3 base = uColor;

  float edge = max(abs(vL.x), abs(vL.y)) / uHalf;
  float ring = uRingAmt * smoothstep(0.66, 0.72, edge);
  base = mix(base, uRing, ring);
  light = mix(light, vec3(1.0), ring * 0.7);

  // 非重點貼紙：壓暗但保留色相，仍看得出是什麼顏色
  float grey = dot(base, vec3(0.30, 0.59, 0.11));
  base = mix(base, mix(base, vec3(grey), 0.30) * 0.17, uDim);

  vec3 R = reflect(-V, N);
  float fres = 0.018 + 0.34 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 c = base * light + studio(R) * fres * uGloss * (1.0 - 0.75 * uDim) * (1.0 - ring * 0.6);
  outColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const FLAT_VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
uniform mat4 uProj, uView, uModel;
out float vT; out vec2 vL;
void main() { vT = aNrm.x; vL = aPos.xz; gl_Position = uProj * uView * uModel * vec4(aPos, 1.0); }`;

const FLAT_FRAG = `#version 300 es
precision highp float;
in float vT; in vec2 vL;
uniform vec4 uColor; uniform float uFlow; uniform float uShadow, uInk;
out vec4 outColor;
float frame(vec2 p, float half_, float r) {
  vec2 q = abs(p) - half_ + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float line(float d, float w) { float f = fwidth(d); return 1.0 - smoothstep(w, w + f * 1.4, abs(d)); }
void main() {
  if (uShadow > 0.0) {
    // 比賽墊：柔和的影子與兩圈框線
    float shade = 0.46 * (1.0 - smoothstep(0.55, 2.7, length(vL)));
    float ink = 0.20 * line(frame(vL, 2.75, 0.55), 0.012) + 0.10 * line(frame(vL, 3.05, 0.75), 0.008);
    ink *= (1.0 - smoothstep(2.6, 4.2, length(vL))) * uInk;
    outColor = vec4(vec3(ink), ink + shade * (1.0 - ink)) * uShadow;
    return;
  }
  vec4 c = uColor;
  if (uFlow >= 0.0) c.rgb += 0.30 * smoothstep(0.16, 0.0, abs(vT - uFlow));
  outColor = vec4(c.rgb * c.a, c.a);
}`;

const srgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const flat = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** 顏色順序：白 紅 綠 黃 橘 藍 */
export const PALETTE = ['#f7f9fa', '#cf1322', '#0fa24b', '#ffd60a', '#ff7a14', '#1257d6'];
const BODY = srgb('#17191c');
const GREY = srgb('#6d7a83');
const RING_FOCUS = srgb('#ff1f8f');
const RING_HOME = srgb('#ffffff');
const ARROW = flat('#ff2d92');

const HOME_VIEW = { yaw: 0.62, pitch: 0.50 };
const FOV = 0.42;
const HALF = 0.435;

const FACE_BASIS = [0, 1, 2, 3, 4, 5].map((f) => {
  const [a, b, c] = [0, 1, 3].map((k) => FACELETS[f * 9 + k].pos);
  return { x: b.map((v, i) => v - a[i]), y: a.map((v, i) => v - c[i]), n: NORMALS[f] };
});
const STICKER_BASE = FACELETS.map((f) => {
  const { x, y, n } = FACE_BASIS[f.faceIndex];
  return basis(x, y, n, f.pos.map((v, k) => v + n[k] * 0.494));
});
const BODIES = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) BODIES.push({ pos: [x, y, z], m: translation([x, y, z]) });

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;

export class CubeView {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = SOLVED;
    this.yaw = HOME_VIEW.yaw;
    this.pitch = HOME_VIEW.pitch;
    this.zoom = 1;
    this.marks = { focus: null, home: false, grey: null };
    this.arrow = null;
    this.showBack = false;
    this.plain = false;    // 不畫比賽墊的框線
    this.reducedMotion = false;
    /** 使用者拖曳轉完一層時呼叫，參數是轉法名稱 */
    this.onTurn = null;
    /** 使用者開始碰方塊時呼叫；回傳 false 表示現在不能轉（改為轉視角） */
    this.canTurn = null;
    /** 每畫完一格呼叫，給面代號之類的 HTML 疊圖定位 */
    this.onFrame = null;

    this.anim = null;      // 進行中的轉動
    this.camera = null;    // 進行中的視角動畫
    this.drag = null;      // 進行中的拖曳
    this.pointers = new Map();
    this.pulseUntil = 0;
    this.pop = 0;
    this.scheduled = false;

    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('這個瀏覽器不支援 WebGL2，無法顯示 3D 方塊');
    this.gl = gl;
    this.setup();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); this.invalidate(); });
    this.bindPointer();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  // ---------- 對外操作 ----------

  /** 直接換成某個狀態（沒有轉動動畫） */
  setState(state, { pop = false } = {}) {
    this.finish();
    this.state = state;
    if (pop && !this.reducedMotion) this.pop = performance.now();
    this.invalidate();
  }

  /** focus：要圈起來的貼紙編號；home：是否標出它們該去的位置；grey：哪些貼紙顯示成灰色 */
  setMarks({ focus = null, home = false, grey = null } = {}) {
    this.marks = { focus: focus && focus.length ? new Set(focus) : null, home, grey };
    this.pulse();
  }

  setArrow(move) {
    if (move === this.arrow) return;
    this.arrow = move;
    this.arrowKey = null;
    this.pulse();
  }

  /** 播放一次轉動；完成後狀態已更新 */
  turn(move, ms = 300) {
    this.finish();
    const { axis, layers, quarter } = parseMove(move);
    return new Promise((resolve) => {
      if (ms <= 0) {
        this.state = apply(this.state, move);
        this.invalidate();
        resolve();
        return;
      }
      this.anim = { axis, layers, from: 0, to: (quarter * Math.PI) / 2, start: performance.now(), ms: Math.abs(quarter) === 2 ? ms * 1.35 : ms, move, resolve, curve: ease };
      this.invalidate();
    });
  }

  /** 立刻結束進行中的轉動 */
  finish() {
    const a = this.anim;
    if (!a) return;
    this.anim = null;
    if (a.move) this.state = apply(this.state, a.move);
    a.resolve?.();
    if (a.user && a.move) this.onTurn?.(a.move);
  }

  get busy() { return Boolean(this.anim || (this.drag && this.drag.kind === 'layer')); }

  resetView() { this.moveCamera(HOME_VIEW.yaw, HOME_VIEW.pitch, 1); }
  get viewMoved() {
    const d = Math.atan2(Math.sin(this.yaw - HOME_VIEW.yaw), Math.cos(this.yaw - HOME_VIEW.yaw));
    return Math.abs(d) > 0.05 || Math.abs(this.pitch - HOME_VIEW.pitch) > 0.05 || Math.abs(this.zoom - 1) > 0.02;
  }

  moveCamera(yaw, pitch, zoom = this.zoom, ms = 420) {
    // 走最短的方向轉回去
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    if (this.reducedMotion) ms = 0;
    if (ms <= 0) { this.yaw = yaw; this.pitch = pitch; this.zoom = zoom; this.camera = null; this.invalidate(); return; }
    this.camera = { from: [this.yaw, this.pitch, this.zoom], to: [this.yaw + turn, pitch, zoom], start: performance.now(), ms };
    this.invalidate();
  }

  /** 完成時轉一圈 */
  celebrate() {
    if (this.reducedMotion) return;
    this.camera = { from: [this.yaw, this.pitch, this.zoom], to: [this.yaw + Math.PI * 2, HOME_VIEW.pitch, 1], start: performance.now(), ms: 1300 };
    this.invalidate();
  }

  /** 世界座標 → 畫布上的 CSS 像素 */
  project(p) {
    const v = transform(this.viewProj, p);
    return [(v[0] * 0.5 + 0.5) * this.width, (0.5 - v[1] * 0.5) * this.height];
  }

  /** 某個面的中心與是否朝向鏡頭 */
  faceAnchor(f) {
    const n = NORMALS[f];
    const c = n.map((v) => v * 1.52);
    const [x, y] = this.project(c);
    const toEye = normalize(this.eye.map((v, k) => v - c[k]));
    return { x, y, facing: dot(n, toEye) };
  }

  // ---------- 渲染 ----------

  setup() {
    const gl = this.gl;
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    this.solid = program(VERT, FRAG);
    this.flat = program(FLAT_VERT, FLAT_FRAG);
    this.bodyMesh = this.mesh(roundedBox(0.497, 0.085));
    this.stickerMesh = this.mesh(sticker(HALF, 0.115, 0.034, 0.02));
    const g = 4.2;
    this.groundMesh = this.mesh({ verts: new Float32Array([-g, 0, -g, 0, 0, 0, g, 0, -g, 0, 0, 0, g, 0, g, 0, 0, 0, -g, 0, g, 0, 0, 0]), index: new Uint16Array([0, 2, 1, 0, 3, 2]) });
    this.arrowMesh = this.arrowOutline = null;
    this.arrowKey = null;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
  }

  mesh({ verts, index }, reuse) {
    const gl = this.gl;
    const m = reuse || { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer() };
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    m.count = index.length;
    return m;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = r.width;
    this.height = r.height;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.dpr = dpr;
    this.draw(performance.now()); // 立刻重畫，縮放視窗時才不會閃一下空白
  }

  pulse() {
    this.pulseUntil = this.reducedMotion ? 0 : performance.now() + 5200;
    this.invalidate();
  }

  invalidate() {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame((t) => { this.scheduled = false; this.step(t); });
  }

  step(now) {
    let again = false;
    const a = this.anim;
    if (a) {
      const t = Math.min(1, Math.max(0, now - a.start) / a.ms);
      a.angle = a.from + (a.to - a.from) * a.curve(t);
      if (t >= 1) this.finish();
      again = true;
    }
    const c = this.camera;
    if (c) {
      const t = Math.min(1, Math.max(0, now - c.start) / c.ms), k = ease(t);
      [this.yaw, this.pitch, this.zoom] = c.from.map((v, i) => v + (c.to[i] - v) * k);
      if (t >= 1) this.camera = null;
      again = true;
    }
    if (this.pop) { if (now - this.pop > 260) this.pop = 0; again = true; }
    if (now < this.pulseUntil && (this.marks.focus || this.arrow)) again = true;
    this.draw(now);
    if (again) this.invalidate();
  }

  draw(now) {
    if (this.lost || !this.width) return;
    const gl = this.gl;
    const W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this.setCamera(this.yaw, this.pitch, W / H, false, this.showBack && W > H * 0.95 ? 0.07 : 0);
    this.drawScene(now, true);

    if (this.showBack) {
      // 背面小窗：從正對角的另一側看同一顆方塊
      const size = Math.round(Math.min(W, H) * (W < 700 * this.dpr ? 0.34 : 0.3));
      const pad = Math.round(8 * this.dpr);
      const main = { eye: this.eye, view: this.view, proj: this.proj, viewProj: this.viewProj };
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(pad, pad, size, size);
      gl.viewport(pad, pad, size, size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.setCamera(this.yaw + Math.PI, -this.pitch, 1, true);
      this.drawScene(now, false);
      gl.disable(gl.SCISSOR_TEST);
      Object.assign(this, main); // 之後的點選與標示都以主畫面為準
      this.backSize = (size + pad) / this.dpr;
    }
    this.onFrame?.(this);
  }

  /** shift：整個畫面往右移多少（畫面半寬的比例） */
  setCamera(yaw, pitch, aspect, inset = false, shift = 0) {
    // 方塊轉到任何角度，上下最多到 2.62；左右用不到那麼寬，直式畫面可以再放大一點
    const dist = Math.max(2.62 / Math.sin(FOV / 2), 2.4 / Math.sin(Math.atan(Math.tan(FOV / 2) * aspect))) / (inset ? 1.08 : this.zoom);
    const eye = [Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist];
    this.proj = perspective(FOV, aspect, 1, 60);
    this.proj[8] = -shift;
    this.view = lookAt(eye, [0, 0, 0], [0, 1, 0]);
    this.viewProj = multiply(this.proj, this.view);
    this.eye = eye;
  }

  drawScene(now, withGround) {
    const gl = this.gl;
    const turning = this.anim || (this.drag?.kind === 'layer' ? this.drag : null);
    const spin = turning ? axisRotation(turning.axis, turning.angle || 0) : null;
    let world = identity();
    if (this.pop && !this.reducedMotion) {
      const k = 0.93 + 0.07 * easeOut(Math.min(1, (now - this.pop) / 260));
      world = new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]);
    }
    const place = (m, pos) => {
      const local = spin && turning.layers.includes(pos[turning.axis]) ? multiply(spin, m) : m;
      return this.pop ? multiply(world, local) : local;
    };

    if (withGround && this.pitch > 0.02) {
      gl.useProgram(this.flat.p);
      const f = this.flat.u;
      gl.uniformMatrix4fv(f.uProj, false, this.proj);
      gl.uniformMatrix4fv(f.uView, false, this.view);
      gl.uniformMatrix4fv(f.uModel, false, translation([0, -1.75, 0]));
      gl.uniform1f(f.uShadow, Math.min(1, this.pitch / 0.2));
      gl.uniform1f(f.uInk, this.plain ? 0 : 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(this.groundMesh.vao);
      gl.drawElements(gl.TRIANGLES, this.groundMesh.count, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.useProgram(this.solid.p);
    const u = this.solid.u;
    gl.uniformMatrix4fv(u.uProj, false, this.proj);
    gl.uniformMatrix4fv(u.uView, false, this.view);
    gl.uniform1f(u.uHalf, HALF);

    // 方塊本體
    gl.uniform3fv(u.uColor, BODY);
    gl.uniform1f(u.uGloss, 0.9);
    gl.uniform1f(u.uDim, 0);
    gl.uniform1f(u.uRingAmt, 0);
    gl.bindVertexArray(this.bodyMesh.vao);
    for (const b of BODIES) {
      gl.uniformMatrix4fv(u.uModel, false, place(b.m, b.pos));
      gl.drawElements(gl.TRIANGLES, this.bodyMesh.count, gl.UNSIGNED_SHORT, 0);
    }

    // 貼紙
    const { focus, home, grey } = this.marks;
    const wave = now < this.pulseUntil ? 0.72 + 0.28 * Math.cos(((this.pulseUntil - now) / 650) * Math.PI) : 1;
    let targets = null;
    if (focus && home) {
      targets = new Set([...focus].map((id) => homeOf(id, this.state)));
    }
    gl.uniform1f(u.uGloss, 1);
    gl.bindVertexArray(this.stickerMesh.vao);
    for (const f of FACELETS) {
      const id = this.state[f.i];
      const hidden = grey ? grey(id) : false;
      const on = focus ? focus.has(id) : false;
      const target = !on && targets ? targets.has(f.i) : false;
      gl.uniform3fv(u.uColor, hidden ? GREY : this.colors[colorOf(id)]);
      gl.uniform1f(u.uDim, focus && !on ? (f.i % 9 === 4 ? 0.35 : 0.82) : 0);
      gl.uniform1f(u.uRingAmt, on ? wave : target ? wave * 0.9 : 0);
      gl.uniform3fv(u.uRing, on ? RING_FOCUS : RING_HOME);
      gl.uniformMatrix4fv(u.uModel, false, place(STICKER_BASE[f.i], f.pos));
      gl.drawElements(gl.TRIANGLES, this.stickerMesh.count, gl.UNSIGNED_SHORT, 0);
    }

    if (this.arrow && !turning) this.drawArrow(now);
  }

  drawArrow(now) {
    const gl = this.gl;
    const { axis, layers, quarter } = parseMove(this.arrow);
    // 從鏡頭看得到的兩個側面之間畫箭頭
    const others = [0, 1, 2].filter((k) => k !== axis);
    const seen = others.map((k) => { const n = [0, 0, 0]; n[k] = this.eye[k] >= 0 ? 1 : -1; return n; });
    const along = [0, 0, 0];
    along[axis] = 1;
    // 正向旋轉會把 n 帶到 along × n
    const forward = dot(cross(along, seen[0]), seen[1]) * Math.sign(quarter) > 0;
    const [from, to] = forward ? seen : [seen[1], seen[0]];
    const key = `${this.arrow}|${from}|${to}`;
    if (this.arrowKey !== key) {
      const n = layers.length;
      const shape = { from, to, along, center: layers.reduce((a, b) => a + b, 0) / n, half: [0, 0.17, 0.3, 0.24][n], head: [0, 0.4, 0.58, 0.52][n], heads: Math.abs(quarter) === 2 ? 2 : 1 };
      this.arrowMesh = this.mesh(ribbon(shape), this.arrowMesh);
      this.arrowOutline = this.mesh(ribbon({ ...shape, grow: 0.07 }), this.arrowOutline);
      this.arrowKey = key;
    }
    gl.useProgram(this.flat.p);
    const f = this.flat.u;
    gl.uniformMatrix4fv(f.uProj, false, this.proj);
    gl.uniformMatrix4fv(f.uView, false, this.view);
    gl.uniformMatrix4fv(f.uModel, false, identity());
    gl.uniform1f(f.uShadow, 0);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(f.uFlow, -1);
    gl.uniform4f(f.uColor, 1, 1, 1, 0.96);
    gl.bindVertexArray(this.arrowOutline.vao);
    gl.drawElements(gl.TRIANGLES, this.arrowOutline.count, gl.UNSIGNED_SHORT, 0);
    const running = now < this.pulseUntil;
    gl.uniform1f(f.uFlow, running ? ((now / 1100) % 1.5) - 0.2 : -1);
    gl.uniform4f(f.uColor, ...ARROW, 1);
    gl.bindVertexArray(this.arrowMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.arrowMesh.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  colors = PALETTE.map(srgb);

  // ---------- 指標操作 ----------

  /** 螢幕座標打到方塊的哪一格：{ pos, n, point }，沒打到回傳 null */
  pick(x, y) {
    // 由鏡頭的三個方向直接算出視線
    const v = this.view;
    const right = [v[0], v[4], v[8]], up = [v[1], v[5], v[9]], back = [v[2], v[6], v[10]];
    const nx = (x / this.width) * 2 - 1, ny = 1 - (y / this.height) * 2;
    const kx = (nx + this.proj[8]) / this.proj[0], ky = ny / this.proj[5];
    const dir = normalize([0, 1, 2].map((k) => right[k] * kx + up[k] * ky - back[k]));
    let near = -Infinity, far = Infinity, face = null;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(dir[k]) < 1e-9) { if (Math.abs(this.eye[k]) > 1.53) return null; continue; }
      let a = (-1.53 - this.eye[k]) / dir[k], b = (1.53 - this.eye[k]) / dir[k];
      const sign = a < b ? -1 : 1;
      if (a > b) [a, b] = [b, a];
      if (a > near) { near = a; face = [k, sign]; }
      far = Math.min(far, b);
    }
    if (near > far || near < 0) return null;
    const point = this.eye.map((e, k) => e + dir[k] * near);
    const n = [0, 0, 0];
    n[face[0]] = face[1];
    const pos = point.map((c, k) => (k === face[0] ? face[1] : Math.max(-1, Math.min(1, Math.round(c)))));
    return { pos, n, point };
  }

  bindPointer() {
    const el = this.canvas;
    const local = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

    el.addEventListener('pointerdown', (e) => {
      const [x, y] = local(e);
      try { el.setPointerCapture(e.pointerId); } catch { /* 指標已經離開 */ }
      this.pointers.set(e.pointerId, [x, y]);
      this.camera = null;
      if (this.pointers.size === 2) {
        // 第二指放下：改成轉視角與縮放
        if (this.drag?.kind === 'layer') this.releaseLayer(true);
        const [a, b] = [...this.pointers.values()];
        this.drag = { kind: 'pinch', mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: this.zoom };
        return;
      }
      if (this.pointers.size > 2) return;
      this.finish();
      const hit = e.button === 2 || e.shiftKey ? null : this.pick(x, y);
      if (hit && (this.canTurn ? this.canTurn() !== false : true)) this.drag = { kind: 'pending', hit, x, y, time: e.timeStamp };
      else this.drag = { kind: 'orbit', x, y };
      this.pulseUntil = 0;
      el.classList.add('dragging');
    });

    el.addEventListener('pointermove', (e) => {
      const [x, y] = local(e);
      if (!this.pointers.has(e.pointerId)) {
        el.classList.toggle('over', e.pointerType === 'mouse' && Boolean(this.pick(x, y)));
        return;
      }
      this.pointers.set(e.pointerId, [x, y]);
      const d = this.drag;
      if (!d) return;
      if (d.kind === 'orbit') {
        this.orbit(x - d.x, y - d.y);
        d.x = x;
        d.y = y;
      } else if (d.kind === 'pinch' && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.orbit(mid[0] - d.mid[0], mid[1] - d.mid[1]);
        d.mid = mid;
        this.zoom = Math.max(0.6, Math.min(1.5, d.zoom * (gap / d.gap)));
        this.invalidate();
      } else if (d.kind === 'pending') {
        const dx = x - d.x, dy = y - d.y;
        if (Math.hypot(dx, dy) > 7) this.startLayer(d, dx, dy);
        if (this.drag.kind === 'layer') this.dragLayer(x, y, e.timeStamp);
      } else if (d.kind === 'layer') {
        this.dragLayer(x, y, e.timeStamp);
      }
    });

    const end = (e) => {
      if (!this.pointers.delete(e.pointerId)) return;
      const d = this.drag;
      if (d?.kind === 'layer') this.releaseLayer(e.type === 'pointercancel', e.timeStamp);
      else if (d?.kind === 'pinch' && this.pointers.size === 1) {
        const [x, y] = [...this.pointers.values()][0];
        this.drag = { kind: 'orbit', x, y };
        return;
      }
      if (!this.pointers.size) {
        if (this.drag?.kind !== 'layer') this.drag = null;
        el.classList.remove('dragging');
      }
      this.invalidate();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.6, Math.min(1.5, this.zoom * Math.exp(-e.deltaY * 0.0012)));
      this.invalidate();
    }, { passive: false });
  }

  orbit(dx, dy) {
    this.yaw -= dx * 0.0095;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * 0.0095));
    this.invalidate();
  }

  /** 由手指方向決定要轉哪一層：比較兩個切線方向在螢幕上的投影 */
  startLayer(d, dx, dy) {
    const { hit } = d;
    const normalAxis = hit.n.findIndex((v) => v !== 0);
    const start = this.project(hit.point);
    let best = null;
    for (let k = 0; k < 3; k++) {
      if (k === normalAxis) continue;
      const t = [0, 0, 0];
      t[k] = 1;
      const end = this.project(hit.point.map((v, i) => v + t[i] * 0.5));
      const sx = (end[0] - start[0]) * 2, sy = (end[1] - start[1]) * 2, len = Math.hypot(sx, sy);
      if (len < 4) continue;
      const along = (dx * sx + dy * sy) / len;
      if (!best || Math.abs(along) > Math.abs(best.along)) best = { along, t, ux: sx / len, uy: sy / len, len };
    }
    if (!best) return;
    // 表面往 t 移動 = 繞 n × t 旋轉
    const r = cross(hit.n, best.t);
    const axis = r.findIndex((v) => Math.abs(v) > 0.5);
    this.drag = {
      kind: 'layer', axis, layers: [hit.pos[axis]], sign: Math.sign(r[axis]), angle: 0,
      x: d.x, y: d.y, ux: best.ux, uy: best.uy, len: best.len, lead: Math.sign(best.along) * 7, speed: null, time: d.time,
    };
  }

  dragLayer(x, y, time) {
    const d = this.drag;
    const moved = ((x - d.x) * d.ux + (y - d.y) * d.uy - d.lead) / d.len;
    const angle = Math.max(-Math.PI, Math.min(Math.PI, d.sign * moved * 0.92));
    if (time > d.time) {
      // 從按下的那一刻就開始量速度，手機上很快一撥只會收到兩三個位置
      const v = (angle - d.angle) / (time - d.time);
      d.speed = d.speed === null ? v : (d.speed + v) / 2;
      d.time = time;
      d.angle = angle;
    }
    this.invalidate();
  }

  releaseLayer(cancel = false, time = 0) {
    const d = this.drag;
    this.drag = null;
    this.finish(); // 拖曳途中又按了鍵盤：先把那一下做完
    const quarterTurn = Math.PI / 2;
    let q = cancel ? 0 : Math.round(d.angle / quarterTurn);
    // 快速一撥也算一次轉動；停住一會兒才放手就不算
    if (!cancel && q === 0 && time - d.time < 90 && Math.abs(d.speed) > 0.0022 && Math.abs(d.angle) > 0.12 && d.speed * d.angle > 0) q = Math.sign(d.angle);
    const to = q * quarterTurn;
    const move = moveFromTurn(d.axis, d.layers[0], q);
    const ms = Math.max(70, Math.min(170, Math.abs(to - d.angle) * 150));
    this.anim = { axis: d.axis, layers: d.layers, from: d.angle, angle: d.angle, to, start: performance.now(), ms, move, user: true, curve: easeOut };
    this.invalidate();
  }
}
