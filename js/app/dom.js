// 極小的 DOM 工具：h('button.primary', { onclick }, '文字')。

export function h(tag, props, ...children) {
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { children.unshift(props); props = null; }
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.classList.add(...v.split(' ').filter(Boolean));
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, children);
  return el;
}

function add(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
}

export function fill(el, ...children) {
  el.replaceChildren();
  add(el, children);
  return el;
}

/** 內文標記：`…` 是轉法代號（等寬字），**…** 是粗體 */
export function rich(text) {
  return String(text).split('`').flatMap((part, i) => (i % 2 ? [h('code.mv', part)] : part.split('**').map((t, k) => (k % 2 ? h('strong', t) : t))));
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 圖示（24×24，線條） ----------

const PATHS = {
  cube: '<path d="M12 2.8 20 7.2v9.6l-8 4.4-8-4.4V7.2z"/><path d="M4 7.2l8 4.5 8-4.5M12 11.7v9.5"/>',
  steps: '<path d="M4 19h5v-5h5V9h5V4"/><path d="M15.5 4H19v3.5"/>',
  book: '<path d="M12 6.2C10 4.7 7.3 4.2 4 4.4v13.4c3.3-.2 6 .3 8 1.8 2-1.5 4.700-2 8-1.8V4.400c-3.300-.2-6 .3-8 1.800zM12 6.200v13.400"/>',
  grid: '<rect x="4" y="4" width="6.500" height="6.500" rx="1.300"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.300"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.300"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.300"/>',
  branch: '<circle cx="6" cy="5" r="2.200"/><circle cx="6" cy="19" r="2.200"/><circle cx="18" cy="8" r="2.200"/><path d="M6 7.200v9.600M18 10.200c0 4-5 3.800-11 6.200"/>',
  play: '<path d="M7.500 4.800v14.400L19 12z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.400"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>',
  nextStep: '<path d="M6 5l7 7-7 7M17.500 5v14"/>',
  prevStep: '<path d="M18 5l-7 7 7 7M6.500 5v14"/>',
  undo: '<path d="M8.500 5 4 9.500 8.500 14"/><path d="M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3"/>',
  redo: '<path d="M15.500 5 20 9.500 15.500 14"/><path d="M19.500 9.500H10a5.500 5.500 0 0 0 0 11h3"/>',
  reset: '<path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500"/><path d="M4.500 3.800v4.400h4.400"/>',
  shuffle: '<path d="M3.500 7H7c5 0 5 10 10 10h3.500M3.500 17H7c1.600 0 2.700-1 3.600-2.400M13.600 9.300C14.500 8 15.500 7 17 7h3.500"/><path d="M18 4.300 20.700 7 18 9.700M18 14.300l2.700 2.700-2.700 2.700"/>',
  bulb: '<path d="M9 17.500h6M10 20.500h4"/><path d="M12 3.500a6 6 0 0 0-3.600 10.800c.6.500.9 1.200.9 1.900v1.300h5.400v-1.300c0-.7.300-1.400.9-1.900A6 6 0 0 0 12 3.500z"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 2.800v2.600M12 18.600v2.600M2.800 12h2.600M18.600 12h2.600M5.500 5.500l1.800 1.800M16.700 16.700l1.800 1.800M5.500 18.500l1.800-1.800M16.700 7.300l1.800-1.800"/>',
  view: '<path d="M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3"/><circle cx="12" cy="12" r="4.200"/>',
  back: '<rect x="3.500" y="3.500" width="11" height="11" rx="2"/><path d="M9.500 18v.5a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2H18"/>',
  label: '<path d="M7 19V5h10M7 12h7.500"/>',
  check: '<path d="M4.500 12.500 10 18 19.500 6.500"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  brush: '<path d="M19.800 4.200 11 13M11 13c-2.700-.6-5 .6-5.400 3.200-.2 1.400-.8 2.300-2.100 3 4.500 1.600 9.300.4 9.400-3.900 0-.9-.7-1.900-1.900-2.300z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  repeat: '<path d="M17 3.500 20.500 7 17 10.500"/><path d="M20 7H8a4.500 4.500 0 0 0-4.500 4.500v.5M7 20.500 3.500 17 7 13.500"/><path d="M4 17h12a4.500 4.500 0 0 0 4.500-4.500V12"/>',
  save: '<path d="M6 4h12v16.500l-6-4.300-6 4.300z"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  install: '<path d="M12 3.500v11M7.500 10.500 12 15l4.500-4.500M4.500 19.500h15"/>',
  share: '<path d="M12 14.500V3.500M8 7l4-3.800L16 7M8.500 10.500H6v10h12v-10h-2.500"/>',
  expand: '<path d="M4 9.500V4h5.500M20 9.500V4h-5.500M4 14.500V20h5.500M20 14.500V20h-5.500"/>',
  shrink: '<path d="M9.500 4v5.500H4M14.500 4v5.500H20M9.500 20v-5.500H4M14.500 20v-5.500H20"/>',
};

export function icon(name, size = 22) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
  return t.content.firstChild;
}
