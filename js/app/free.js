// 自由操作：使用者拖曳、按鈕、鍵盤的轉動都記進這一題（Session），並負責出題動畫。
import { invertMove, solvedWith } from '../core/cube.js';
import { solver } from '../solver/client.js';
import { settings } from './store.js';

export class FreeControl {
  constructor(stage, session) {
    this.stage = stage;
    this.session = session;
    this.busy = false;     // 正在出題
    this.runId = 0;        // 正在連續做一串轉法時不為 0
    this.ticket = 0;       // 換題或換分頁時讓進行中的動畫停下
    this.listeners = new Set();
  }

  get running() { return this.runId !== 0; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { this.listeners.forEach((fn) => fn()); }

  attach() {
    this.ticket++;
    this.busy = false;
    this.stage.attach(this);
    this.stage.setState(this.session.state);
  }

  detach() { this.ticket++; this.busy = false; this.runId = 0; }

  // 給舞台呼叫
  canTurn() { if (this.busy) return false; this.ticket++; return true; }
  onTurn(move) { this.session.push(move); }

  /** 按鈕或鍵盤轉一下 */
  turn(move) {
    if (this.busy) return;
    this.ticket++;
    this.stage.view.finish();
    this.session.push(move);
    this.stage.turn(move, Math.min(220, 300 / settings.speed));
  }

  undo() {
    if (this.busy) return;
    this.ticket++;
    this.stage.view.finish();
    const e = this.session.undo();
    if (e) this.stage.turn(invertMove(e.move), 180);
  }

  redo() {
    if (this.busy) return;
    this.ticket++;
    this.stage.view.finish();
    const e = this.session.redo();
    if (e) this.stage.turn(e.move, 180);
  }

  /** 沒有動畫地跳到另一個狀態；change 負責改 session */
  jump(change) {
    if (this.busy) return;
    this.stage.view.finish();
    this.ticket++;
    change();
    this.stage.setState(this.session.state, { pop: true });
  }
  restart() { this.rewindTo(0); }
  rewindTo(n) { this.jump(() => this.session.rewind(n)); }

  /** 連續做一串轉法；tag 是進階模擬的段落名稱。中途自己動手就會停下。 */
  async run(moves, tag = null) {
    if (this.busy) return false;
    this.stage.view.finish();
    const ticket = ++this.ticket;
    this.runId = ticket;
    for (const move of moves) {
      this.session.push(move, tag);
      await this.stage.turn(move);
      if (ticket !== this.ticket) break;
    }
    const done = ticket === this.ticket;
    if (this.runId === ticket) { this.runId = 0; this.emit(); }
    return done;
  }

  /** 出題，並用快轉動畫把方塊打亂 */
  async scramble(kind = settings.scramble) {
    if (this.busy) return false;
    this.stage.view.finish();
    const ticket = ++this.ticket;
    this.setBusy(true);
    try {
      const { state, scramble } = await solver.scramble(kind);
      if (ticket !== this.ticket) return false;
      this.session.begin(state, scramble);
      if (!this.stage.view.reducedMotion) {
        this.stage.setState(solvedWith(scramble.up, scramble.front));
        for (const move of scramble.moves) {
          await this.stage.turn(move, 62);
          if (ticket !== this.ticket) return false;
        }
      }
      this.stage.setState(state);
      return true;
    } catch (e) {
      if (ticket === this.ticket) this.stage.say(e.message, 'bad', 5000);
      return false;
    } finally {
      if (ticket === this.ticket) this.setBusy(false);
    }
  }

  setBusy(on) { this.busy = on; this.emit(); }
}
