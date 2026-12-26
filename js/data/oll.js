// OLL：頂面同色的 57 種情況。
// alg 是主要公式，alt 是其他常見公式。括號是手指分段。
// 每一條都由 tests/algs.test.mjs 驗證：不會動到前兩層、解完頂面同色、57 種不重複。
// edge：頂面黃色邊塊的形狀（dot 點、line 一字、L、cross 十字），測試會核對。

export const OLL_GROUPS = [
  { id: 'cross', name: '十字型', edge: 'cross', ids: [21, 22, 23, 24, 25, 26, 27] },
  { id: 'dot', name: '點型', edge: 'dot', ids: [1, 2, 3, 4, 17, 18, 19] },
  { id: 'square', name: '方塊型', edge: 'L', ids: [5, 6] },
  { id: 'smallbolt', name: '小閃電', edge: 'L', ids: [7, 8, 11, 12] },
  { id: 'bigbolt', name: '大閃電', edge: 'line', ids: [39, 40] },
  { id: 'fish', name: '大魚型', edge: 'L', ids: [9, 10, 35, 37] },
  { id: 'knight', name: '馬步型', edge: 'line', ids: [13, 14, 15, 16] },
  { id: 'awkward', name: '怪形', edge: 'L', ids: [29, 30, 41, 42] },
  { id: 'p', name: 'P 型', edge: 'L', ids: [31, 32, 43, 44] },
  { id: 't', name: 'T 型', edge: 'line', ids: [33, 45] },
  { id: 'c', name: 'C 型', edge: 'line', ids: [34, 46] },
  { id: 'w', name: 'W 型', edge: 'L', ids: [36, 38] },
  { id: 'smallL', name: '小 L 型', edge: 'L', ids: [47, 48, 49, 50, 53, 54] },
  { id: 'line', name: '長條型', edge: 'line', ids: [51, 52, 55, 56] },
  { id: 'corners', name: '四角已好', edge: null, ids: [20, 28, 57] },
];

// 有專屬名字的情況
const NAME = {
  2: '點型（十字兩段）', 20: '四邊全反', 21: '雙車燈（H）', 22: '單車燈加雙角（Pi）', 23: '車頭燈', 24: 'T 字車燈', 25: '蝴蝶結',
  26: '左小魚', 27: '右小魚', 28: '箭頭', 33: 'T 型（帶車尾）', 44: 'P 型（L 變十字）', 45: 'T 型（一字變十字）', 57: '四角好、一字',
};

const LIST = [
  [1, "(R U2 R') (R' F R F') U2 (R' F R F')"],
  [2, "F (R U R' U') F' f (R U R' U') f'", ["r U r' U2 r U2 R' U2 R U' r'"]],
  [3, "f (R U R' U') f' U' F (R U R' U') F'", ["r' R2 U R' U r U2 r' U M'"]],
  [4, "f (R U R' U') f' U F (R U R' U') F'", ["M U' r U2 r' U' R U' R' M'"]],
  [5, "r' U2 (R U R' U) r", ["l' U2 L U L' U l"]],
  [6, "r U2 (R' U' R U') r'"],
  [7, "r U (R' U R) U2 r'"],
  [8, "r' U' (R U' R') U2 r", ["l' U' L U' L' U2 l"]],
  [9, "(R U R' U') R' F (R2 U R' U') F'"],
  [10, "(R U R' U) (R' F R F') (R U2 R')"],
  [11, "r' (R2 U R' U R U2 R') U M'", ["r U R' U R' F R F' R U2 r'"]],
  [12, "M' (R' U' R U' R' U2 R) U' M"],
  [13, "F (U R U' R2) F' (R U R U') R'", ["r U' r' U' r U r' F' U F"]],
  [14, "(R' F R U R') F' R (F U' F')"],
  [15, "(r' U' r) (R' U' R U) (r' U r)", ["l' U' l L' U' L U l' U l"]],
  [16, "(r U r') (R U R' U') (r U' r')"],
  [17, "(R U R' U) (R' F R F') U2 (R' F R F')", ["F R' F' R2 r' U R U' R' U' M'"]],
  [18, "r U (R' U R) U2 r2 U' (R U' R') U2 r"],
  [19, "r' (R U R U R' U' M') (R' F R F')", ["M U R U R' U' M' R' F R F'"]],
  [20, "r (U R' U' M2) (U R U' R') U' M'", ["M U R U R' U' M2 U R U' r'"]],
  [21, "(R U2 R') (U' R U R') (U' R U' R')", ["F (R U R' U')3 F'"]],
  [22, "R U2 (R2 U' R2 U' R2) U2 R"],
  [23, "(R2 D') (R U2 R') D (R U2 R)", ["R2 D R' U2 R D' R' U2 R'"]],
  [24, "(r U R' U') (r' F R F')"],
  [25, "F' (r U R' U') (r' F R)", ["R' F R B' R' F' R B"]],
  [26, "(R U2 R') (U' R U' R')", ["R' U' R U' R' U2 R", "L' U' L U' L' U2 L"]],
  [27, "(R U R' U) (R U2 R')", ["R' U2 R U R' U R", "L' U2 L U L' U L"]],
  [28, "(r U R' U') M (U R U' R')", ["M' U M U2 M' U M"]],
  [29, "M U (R U R' U') (R' F R F') M'", ["r2 D' r U r' D r2 U' r' U' r"]],
  [30, "(F R' F R2) (U' R' U' R) (U R' F2)", ["r' D' r U' r' D r2 U' r' U r U r'"]],
  [31, "(R' U' F) (U R U' R') F' R", ["S' L' U' L U L F' L' f"]],
  [32, "S (R U R' U') (R' F R f')", ["L U F' U' L' U L F L'"]],
  [33, "(R U R' U') (R' F R F')"],
  [34, "(R U R2 U') (R' F R U) (R U' F')", ["f R f' U' r' U' R U M'"]],
  [35, "(R U2 R') (R' F R F') (R U2 R')"],
  [36, "(L' U' L U') (L' U L U) (L F' L' F)", ["R U R' F' R U R' U' R' F R U' R' F R F'"]],
  [37, "F (R U' R' U') (R U R') F'", ["F R' F' R U R U' R'"]],
  [38, "(R U R' U) (R U' R' U') (R' F R F')"],
  [39, "(L F') (L' U' L U) F U' L'", ["f' r U r' U' r' F r S"]],
  [40, "(R' F) (R U R' U') F' U R", ["f R' F' R U R U' R' S'"]],
  [41, "(R U R' U) (R U2 R') F (R U R' U') F'"],
  [42, "(R' U' R U') (R' U2 R) F (R U R' U') F'"],
  [43, "F' (U' L' U L) F", ["R' U' F' U F R", "f' L' U' L U f"]],
  [44, "f (R U R' U') f'", ["F (U R U' R') F'"]],
  [45, "F (R U R' U') F'"],
  [46, "(R' U') (R' F R F') (U R)"],
  [47, "F' (L' U' L U) (L' U' L U) F", ["R' U' R' F R F' R' F R F' U R"]],
  [48, "F (R U R' U') (R U R' U') F'"],
  [49, "r U' (r2 U r2 U r2) U' r"],
  [50, "r' U (r2 U' r2 U' r2) U r'"],
  [51, "f (R U R' U') (R U R' U') f'", ["F (U R U' R') (U R U' R') F'"]],
  [52, "(R U R' U R U') B U' B' R'", ["R' U' R U' R' U F' U F R", "R' F' U' F U' R U R' U R"]],
  [53, "r' (U' R U' R') (U R U' R') U2 r", ["l' U' L U' L' U L U' L' U2 l"]],
  [54, "r (U R' U R) (U' R' U R) U2 r'"],
  [55, "R' F (R U R U') R2 F' (R2 U' R' U) (R U R')", ["R U2 R2 U' R U' R' U2 F R F'"]],
  [56, "r' U' r (U' R' U R) (U' R' U R) r' U r", ["r U r' U R U' R' U R U' R' r U' r'"]],
  [57, "(R U R' U') M' (U R U' r')"],
];

// 兩段式 OLL（先十字、再翻角）會用到的，建議先學
const CORE = new Set([2, 44, 45, 21, 22, 23, 24, 25, 26, 27]);

export const OLL = LIST.map(([id, alg, alt = []]) => {
  const group = OLL_GROUPS.find((g) => g.ids.includes(id));
  return { set: 'oll', id: String(id), no: id, name: NAME[id] || group.name, group: group.id, alg, alt, core: CORE.has(id) };
});
