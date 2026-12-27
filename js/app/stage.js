// 舞台：3D 方塊與疊在上面的提示（握法、面代號、視角按鈕、訊息）。
// 同一時間只有一個「主人」（目前分頁的控制器）負責回應使用者的轉動。
import { FACES, colorOf } from '../core/cube.js';
import { COLOR_NAME } from '../core/describe.js';
import { CubeView, PALETTE } from '../view/cubeview.js';
import { h, fill, icon } from './dom.js';
import { settings, setSetting, onSettings } from './store.js';

const LABEL = { U: '上 U', R: '右 R', F: '前 F', D: '下 D', L: '左 L', B: '後 B' };

export class Stage {
  constructor(root) {
    this.root = root;
    this.owner = null;
    const canvas = h('canvas', { id: 'cube', role: 'img', 'aria-label': '3D 魔術方塊。拖曳方塊上的一排可以轉動，拖曳空白處可以換角度看。' });
    this.labels = FACES.map((f) => h('span.face-label', LABEL[f]));
    this.hold = h('div.hold');
    this.toast = h('div.toast', { role: 'status', 'aria-live': 'polite' });
    this.backCaption = h('span.back-caption', '背面');
    const tool = (name, label, onclick, cls = 'tool') => h(`button.${cls}`, { type: 'button', title: label, 'aria-label': label, onclick }, icon(name, 20));
    this.resetButton = tool('view', '視角歸位', () => this.view.resetView(), 'tool.reset');
    this.backButton = tool('back', '顯示背面小窗', () => setSetting('back', !this.view.showBack), 'tool.back');
    this.labelButton = tool('label', '顯示面代號', () => setSetting('labels', !settings.labels), 'tool.names');
    this.modeButton = h('button.tool.mode', { type: 'button', onclick: () => setSetting('simple', !settings.simple) });
    root.append(canvas, h('div.labels', { 'aria-hidden': 'true' }, this.labels), this.hold, h('div.tools', this.resetButton, this.labelButton, this.backButton, this.modeButton), this.backCaption, this.toast);

    this.view = new CubeView(canvas);
    this.view.canTurn = () => this.owner?.canTurn?.() ?? true;
    this.view.onTurn = (move) => { this.updateHold(); this.owner?.onTurn?.(move); };
    this.view.onFrame = () => this.placeLabels();

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const applyMotion = () => { this.view.reducedMotion = motion.matches; };
    motion.addEventListener('change', applyMotion);
    applyMotion();
    onSettings((key) => { if (['back', 'labels', 'simple'].includes(key)) this.applySettings(); });
    this.wide = matchMedia('(min-width: 1000px)');
    this.wide.addEventListener('change', () => this.applySettings());
    this.applySettings();
  }

  applySettings() {
    const { simple } = settings;
    this.view.showBack = settings.back ?? (this.wide.matches && !simple);
    this.view.plain = simple;
    this.backButton.setAttribute('aria-pressed', String(this.view.showBack));
    this.labelButton.setAttribute('aria-pressed', String(settings.labels));
    this.root.classList.toggle('has-back', this.view.showBack);
    const mode = simple ? '完整畫面：顯示選單和說明' : '簡潔畫面：放大方塊，只留步驟提示';
    this.modeButton.title = mode;
    this.modeButton.setAttribute('aria-label', mode);
    fill(this.modeButton, icon(simple ? 'shrink' : 'expand', 18), h('span', simple ? '完整' : '簡潔'));
    this.view.invalidate();
  }

  /** 換分頁時交出控制權 */
  attach(owner) {
    this.view.finish(); // 還在轉的那一下，要算在原本的分頁
    this.owner = owner;
    this.view.setMarks();
    this.view.setArrow(null);
    this.say('');
  }

  setState(state, options) { this.view.setState(state, options); this.updateHold(); }

  /** 換角度看；below 是從下面往上看 */
  lookFrom(where) { if (where === 'below') this.view.moveCamera(0.62, -0.5, 1, 700); else this.view.resetView(); }

  /** 依播放速度轉一下 */
  async turn(move, ms = 380 / settings.speed) {
    await this.view.turn(move, ms);
    this.updateHold();
  }

  updateHold() {
    const up = colorOf(this.view.state[4]), front = colorOf(this.view.state[22]);
    const key = `${up}${front}`;
    if (this.holdKey === key) return;
    this.holdKey = key;
    const chip = (c) => h('b', h('i.dot', { style: { background: PALETTE[c] } }), COLOR_NAME[c]);
    fill(this.hold, h('span.hold-title', '握法'), h('span', '上', chip(up)), h('span', '前', chip(front)));
  }

  /** 舞台中央下方的短訊息；kind：info / good / bad */
  say(text, kind = 'info', ms = 2600) {
    clearTimeout(this.sayTimer);
    if (!text) { this.toast.classList.remove('show'); return; }
    this.toast.textContent = text;
    this.toast.dataset.kind = kind;
    this.toast.classList.add('show');
    this.sayTimer = setTimeout(() => this.toast.classList.remove('show'), ms);
  }

  placeLabels() {
    const v = this.view;
    const show = settings.labels && !v.pop;
    const size = Math.min(v.width, v.height);
    this.labels.forEach((el, f) => {
      const { x, y, facing } = v.faceAnchor(f);
      const on = show && facing > 0.16;
      el.classList.toggle('show', on);
      if (on) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${Math.max(0.72, Math.min(1.15, size / 480)).toFixed(3)})`;
    });
    this.resetButton.hidden = !v.viewMoved;
    if (v.showBack && v.backSize) this.backCaption.style.setProperty('--size', `${v.backSize}px`);
  }
}
