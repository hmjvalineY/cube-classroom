// 轉法代號的按鍵樣式。底部色條是「這一轉要動的那一面」的中心顏色，
// 會跟著目前的拿法改變，所以拿著實體方塊也能對照。
import { FACE_INDEX, apply, colorOf, parseGroups } from '../core/cube.js';
import { describeMove } from '../core/describe.js';
import { PALETTE } from '../view/cubeview.js';
import { h } from './dom.js';

export function token(move, state, props = {}) {
  const face = FACE_INDEX[move[0].toUpperCase()];
  const color = state && face !== undefined ? PALETTE[colorOf(state[face * 9 + 4])] : null;
  const { title, hint } = describeMove(move);
  const tag = props.onclick ? 'button' : 'span';
  return h(`${tag}.token`, {
    ...(tag === 'button' ? { type: 'button' } : {}),
    title: `${title}：${hint}`,
    'aria-label': `${move}，${title}`,
    style: color ? { '--face': color, '--edge': 'rgb(0 0 0 / .2)' } : {},
    ...props,
  }, move);
}

/** 一段公式：依括號分組，沒有互動 */
export function algView(alg, state = null) {
  let s = state;
  return h('span.alg', parseGroups(alg).map((g) => h(`span.chunk${g.grouped ? '.grouped' : ''}`, g.moves.map((m) => {
    const el = token(m, s);
    if (s) s = apply(s, m);
    return el;
  }))));
}
