// 轉法代號、常用手法、新手公式、花樣。
import { ALG } from '../solver/beginner.js';

/** 轉法代號表 */
export const MOVE_ROWS = [
  { title: '六個面', note: '只寫字母是順時針 90°，加 \' 是逆時針，加 2 是轉半圈。', moves: ['R', 'L', 'U', 'D', 'F', 'B', "R'", "L'", "U'", "D'", "F'", "B'", 'R2', 'L2', 'U2', 'D2', 'F2', 'B2'] },
];
export const MORE_MOVE_ROWS = [
  { title: '中層', note: '只轉中間那一片。M 跟著 L 的方向，E 跟著 D，S 跟著 F。', moves: ['M', "M'", 'M2', 'E', "E'", 'S', "S'"] },
  { title: '雙層（小寫）', note: '外層和相鄰的中層一起轉，也有人寫成 Rw、Uw。', moves: ['r', "r'", 'l', "l'", 'u', "u'", 'd', "d'", 'f', "f'", 'b', "b'"] },
  { title: '整顆翻轉', note: '不改變方塊狀態，只是換個拿法。x 跟著 R 的方向，y 跟著 U，z 跟著 F。', moves: ['x', "x'", 'y', "y'", 'z', "z'"] },
];

/**
 * 常用手法與新手公式。
 * from：solved 從完成狀態開始做；case 從「做完會完成」的題目開始做。
 * mask：這一步還不用管的貼紙顯示成灰色。
 */
export const BASIC_GROUPS = [
  { id: 'trigger', name: '手法' },
  { id: 'beginner', name: '新手公式' },
];
export const BASICS = [
  { id: 'right', group: 'trigger', name: '右手公式', alg: `(${ALG.right})`, from: 'solved', look: '最重要的四步，幾乎每個階段都會用到。連做 6 次會回到原樣，很適合拿來練手指。' },
  { id: 'left', group: 'trigger', name: '左手公式', alg: "(L' U' L U)", from: 'solved', look: '右手公式的鏡像，用左手做。連做 6 次一樣會回到原樣。' },
  { id: 'sledge', group: 'trigger', name: '右前交錯', alg: "(R' F R F')", from: 'solved', look: '右面和前面交錯轉四下，常出現在 F2L 和 OLL。連做 6 次回到原樣。' },
  { id: 'hedge', group: 'trigger', name: '前右交錯', alg: "(F R' F' R)", from: 'solved', look: '「右前交錯」倒過來做，常用來把邊塊翻面再插入。' },
  { id: 'insert-right', group: 'beginner', mask: 'two', name: '往右插入', alg: "(U R U' R') (U' F' U F)", from: 'case', look: '第 3 步用：把前上方的邊塊放進右邊的中層。' },
  { id: 'insert-left', group: 'beginner', mask: 'two', name: '往左插入', alg: "(U' L' U L) (U F U' F')", from: 'case', look: '第 3 步用：把前上方的邊塊放進左邊的中層。' },
  { id: 'yellow-cross', group: 'beginner', mask: 'yellowEdges', name: '十字公式', alg: ALG.cross, from: 'case', look: '第 4 步用：前面轉開、做一次右手公式、前面轉回來。' },
  { id: 'sune', group: 'beginner', mask: 'yellow', name: '小魚公式', alg: ALG.sune, from: 'case', look: '第 5 步用：讓頂面的角翻成黃色。右手一路往上推，最後轉半圈。' },
  { id: 't', group: 'beginner', name: 'T 公式', alg: ALG.tPerm, from: 'case', look: '第 6 步用：車頭燈放左邊，換右邊兩個角。也是速解的 T 排列。' },
  { id: 'ua', group: 'beginner', name: '三邊換（往右）', alg: ALG.uaPerm, from: 'case', look: '第 7 步用：完成面放後面，前面的邊塊要去右邊時使用。' },
  { id: 'ub', group: 'beginner', name: '三邊換（往左）', alg: ALG.ubPerm, from: 'case', look: '第 7 步用：完成面放後面，前面的邊塊要去左邊時使用。' },
].map((x) => ({ set: 'basic', alt: [], ...x }));

/** 花樣：從完成狀態開始做 */
export const PATTERNS = [
  { id: 'checker', name: '西洋棋盤', alg: 'M2 E2 S2', look: '每面都是兩色交錯。只要三個中層各轉半圈。' },
  { id: 'dots', name: '六面圓點', alg: "(M E M' E')", look: '只有中心換了顏色，每面看起來都有一個點。' },
  { id: 'tetris', name: '俄羅斯方塊', alg: "L R F B U' D' L' R'", look: '每面都由兩塊四格的 L 形圍住中心，像俄羅斯方塊。' },
  { id: 'crosses', name: '六面十字', alg: "R2 L' D F2 R' D' R' L U' D R D B2 R' U D2", look: '每面的中心和邊塊同色，四個角換成別的顏色。' },
  { id: 'stripes', name: '直條紋', alg: "F U F R L2 B D' R D2 L D' B R2 L F U F", look: '四個側面都是三色直條，上下兩面維持原樣。' },
  { id: 'cubein', name: '方中方', alg: "F L F U' R U F2 L2 U' L' B D' B' L2 U", look: '每面的角落多了一個 2×2 的小方塊，像方塊裡面還有一顆方塊。' },
  { id: 'cubeincube', name: '三層方塊', alg: "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'", look: '像三顆方塊套在一起，一層包一層。' },
  { id: 'snake', name: '蟒蛇', alg: "F2 R' B' U R' L F' L F' B D' R B L2", look: '一條帶子彎來彎去，繞過六個面，頭尾相連。' },
  { id: 'anaconda', name: '森蚺', alg: "L U B' U' R L' B R' F B' D R D' F'", look: '和蟒蛇一樣頭尾相連，但帶子在每一面都轉彎。' },
  { id: 'spiral', name: '螺旋', alg: "L' B' D U R U' R' D2 R2 D L D' L' R' F U", look: '每面都有一個從中心彎出來的小鉤子。' },
  { id: 'superflip', name: '十二邊全翻', alg: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2", look: '所有角塊都正確，十二個邊塊全部翻面。這是最難解的狀態之一，最少也要 20 步。' },
].map((x) => ({ set: 'pattern', group: 'pattern', alt: [], from: 'solved', ...x }));
