// PLL：頂層歸位的 21 種情況。
// 每一條都由 tests/algs.test.mjs 驗證：解完整顆完成、21 種不重複。

export const PLL_GROUPS = [
  { id: 'edges', name: '只換邊塊', ids: ['Ua', 'Ub', 'H', 'Z'] },
  { id: 'corners', name: '只換角塊', ids: ['Aa', 'Ab', 'E'] },
  { id: 'adjacent', name: '相鄰兩角互換', ids: ['T', 'F', 'Ja', 'Jb', 'Ra', 'Rb'] },
  { id: 'g', name: 'G 系列', ids: ['Ga', 'Gb', 'Gc', 'Gd'] },
  { id: 'diagonal', name: '對角兩角互換', ids: ['Y', 'V', 'Na', 'Nb'] },
];

const LIST = [
  ['Ua', "(R U' R U) (R U R U') (R' U' R2)", ["M2 U M U2 M' U M2"], '後面整條完成，其他三面都是車頭燈。前面的邊塊要去右邊。'],
  ['Ub', "(R2 U) (R U R' U') (R' U') (R' U R')", ["M2 U' M U2 M' U' M2"], '後面整條完成，其他三面都是車頭燈。前面的邊塊要去左邊。'],
  ['H', 'M2 U M2 U2 M2 U M2', ["R2 U2 R U2 R2 U2 R2 U2 R U2 R2"], '四面都是車頭燈，每個邊塊都要和正對面互換。'],
  ['Z', "(M' U M2 U) (M2 U M') (U2 M2 U')", ["M2 U M2 U M' U2 M2 U2 M'"], '四面都是車頭燈，邊塊要和隔壁兩兩互換。'],
  ['Aa', "x (R' U R') D2 (R U' R') D2 R2 x'", ["l' U R' D2 R U' R' D2 R2 x'"], '後面是車頭燈；前左角連同兩側的邊塊都已正確，其他三個角輪換。'],
  ['Ab', "x R2 D2 (R U R') D2 (R U' R) x'", ["l' R' D2 R U R' D2 R U' R x'"], '右面是車頭燈；前左角連同兩側的邊塊都已正確，其他三個角輪換。'],
  ['E', "x' (R U' R' D) (R U R' D') (R U R' D) (R U' R' D') x", [], '四面都沒有車頭燈，也沒有任何兩格同色相鄰。'],
  ['T', "(R U R' U') (R' F) (R2 U' R') U' (R U R' F')", [], '左面是車頭燈，前、後兩面靠左的地方各有一個 2×1 同色塊。'],
  ['F', "(R' U' F') (R U R' U') (R' F) (R2 U' R' U') (R U R' U R)", [], '左面整條完成，其他三面都沒有同色塊。'],
  ['Ja', "(R' U L' U2) (R U' R' U2) (R L)", ["x R2 F R F' R U2 r' U r U2 x'"], '前面整條完成，其他三面各有一個 2×1 同色塊。'],
  ['Jb', "(R U R' F') (R U R' U') (R' F) (R2 U' R')", ["R U2 R' U' R U2 L' U R' U' L"], '左面整條完成，其他三面各有一個 2×1 同色塊。'],
  ['Ra', "(R U' R' U') (R U R D) (R' U' R D') (R' U2 R')", ["R U R' F' R U2 R' U2 R' F R U R U2 R'"], '左面是車頭燈，前面靠左有一個 2×1 同色塊。'],
  ['Rb', "(R' U2 R U2) (R' F R) (U R' U' R') (F' R2)", ["R2 F R U R U' R' F' R U2 R' U2 R"], '前面是車頭燈，左面靠前有一個 2×1 同色塊。'],
  ['Ga', "(R2 U R' U R' U') (R U' R2) (U' D) (R' U R) D'", [], '左面是車頭燈，前面靠右有一個 2×1 同色塊。'],
  ['Gb', "D (R' U' R U) D' (R2 U R') (U R U' R U' R2)", ["R' U' R U D' R2 U R' U R U' R U' R2 D"], '左面是車頭燈，右面靠後有一個 2×1 同色塊。'],
  ['Gc', "(R2 U' R U' R U) (R' U R2) (U D') (R U' R') D", [], '左面是車頭燈，後面靠右有一個 2×1 同色塊。'],
  ['Gd', "D' (R U R' U') D (R2 U' R) (U' R' U R' U R2)", ["R U R' U' D R2 U' R U' R' U R' U R2 D'"], '左面是車頭燈，右面靠前有一個 2×1 同色塊。'],
  ['Y', "F (R U' R' U') (R U R') F' (R U R' U') (R' F R F')", [], '沒有車頭燈；前面靠左、右面靠後各有一個 2×1 同色塊。'],
  ['V', "(R' U R' U') y (R' F' R2 U') (R' U R') (F R F)", ["R' U R U' R' f' U' R U2 R' U' R U' R' f R"], '沒有車頭燈；前左角連同兩側的邊塊都已正確。'],
  ['Na', "(R U R' U) (R U R' F') (R U R' U') (R' F) (R2 U' R') U2 (R U' R')", [], '四面都有靠右的 2×1 同色塊。'],
  ['Nb', "(R' U R U') (R' F') (U' F R) (U R' F R' F') (R U' R)", ["r' D' F r U' r' F' D r2 U r' U' r' F r F'"], '四面都有靠左的 2×1 同色塊。'],
];

// 兩段式 PLL（先換角、再換邊）會用到的，建議先學
const CORE = new Set(['T', 'Y', 'Ua', 'Ub', 'H', 'Z']);

export const PLL = LIST.map(([id, alg, alt, look]) => ({
  set: 'pll', id, name: `${id} 排列`, group: PLL_GROUPS.find((g) => g.ids.includes(id)).id, alg, alt, look, core: CORE.has(id),
}));
