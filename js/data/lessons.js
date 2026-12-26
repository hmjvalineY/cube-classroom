// 課程內容。每一課是一串區塊，畫面依序排出來。
//
// demo 的欄位：
//   end     從「黃上綠前的完成狀態」走到示範終點的公式（省略 = 終點就是完成狀態）
//   parts   示範要做的轉法；起點 = 終點倒著做回去
//   show    只讓這些塊顯示顏色，其他變灰（省略 = 全部顯示）
//   showAt  額外指定要顯示的塊（用終點時的位置）
//   focus   要圈起來的塊（用終點時的位置，或群組名稱）
//   home    標出該去的位置
//   start   起點應有的樣子，給測試核對文字說明用
import { ALG } from '../solver/beginner.js';

const FLOWER = 'F2 B2 L2 R2'; // 完成狀態 → 四片白色花瓣在頂層
const RIGHT = `(${ALG.right})`;
const times = (n) => Array(n).fill(RIGHT).join(' ');
const INSERT_RIGHT = "(U R U' R') (U' F' U F)";
const INSERT_LEFT = "(U' L' U L) (U F U' F')";
const FIRST = ['centers', 'whiteEdges', 'whiteCorners'];
const TWO = [...FIRST, 'middleEdges'];

export const LESSON_PARTS = [
  { id: 'basic', name: '先認識方塊' },
  { id: 'seven', name: '新手七步法' },
  { id: 'speed', name: '速解 CFOP' },
];

export const LESSONS = [
  {
    id: 'pieces', part: 'basic', title: '認識方塊', brief: '中心、邊塊、角塊各有什麼不同',
    blocks: [
      { t: 'p', text: '方塊表面看起來有 54 格，其實只有三種零件。先分清楚它們，後面每一步都會輕鬆很多。' },
      { t: 'demo', title: '中心塊：6 個', text: '每一面正中間那一格。按播放看看：隨便轉幾下，六個中心都還在原來的地方。所以中心是什麼顏色，那一面最後就是什麼顏色。', focus: 'centers', parts: [{ label: '隨便轉幾下', alg: "R U F' L D B2" }], keepSolvedStart: true },
      { t: 'demo', title: '邊塊：12 個', text: '有兩個顏色，夾在兩個面中間。', focus: 'edges', parts: [] },
      { t: 'demo', title: '角塊：8 個', text: '有三個顏色，在方塊的八個角上。', focus: 'corners', parts: [] },
      { t: 'p', text: '對面的顏色是固定的：白對黃、紅對橘、藍對綠。看到白色中心，就知道它的背面是黃色。' },
      { t: 'tip', title: '不是一面一面解，是一層一層解', text: '每一塊同時屬於兩到三個面，只顧單一面一定會弄亂其他面。所以順序是先底層，再中層，最後頂層。' },
    ],
  },
  {
    id: 'notation', part: 'basic', title: '看懂轉法代號', brief: 'R、U、F 加上撇號和 2 是什麼意思',
    blocks: [
      { t: 'p', text: '公式就是把轉法寫成英文字母。六個面各用一個字母：上 U、下 D、左 L、右 R、前 F、後 B。點下面的按鍵，看方塊怎麼轉。' },
      { t: 'moves', set: 'main' },
      { t: 'tip', title: '順時針是「正對著那一面」看的', text: '想像自己正對著那一面看時鐘。所以左面的 `L` 從正面看是往下，後面的 `B` 從正面看會覺得方向相反，這是正常的。' },
      { t: 'quiz', title: '小測驗', text: '方塊下方會列出 6 個代號，照順序直接在方塊上轉出來。轉錯會提示你。' },
      { t: 'h', text: '進階代號' },
      { t: 'p', text: '新手七步法用不到這些，學 OLL 和 PLL 時才會出現，可以先跳過。' },
      { t: 'moves', set: 'more' },
    ],
  },
  {
    id: 'step1', part: 'seven', no: 1, stage: 0, title: '白色十字', brief: '先排出小花，再一片一片翻到底下',
    blocks: [
      { t: 'p', text: '目標是在底層做出白色十字，而且四片的側面顏色都要對到中心。新手最容易卡在這一步，所以拆成兩段：先在黃色中心周圍排一朵「白色小花」，再把花瓣翻到底下。' },
      { t: 'demo', title: '目標長這樣（從下面看）', text: '白色中心旁邊有四片白色，側面的顏色也和各面的中心一樣。', show: ['centers', 'whiteEdges'], parts: [], camera: 'below' },
      { t: 'h', text: '第一段：排出小花' },
      { t: 'p', text: '黃色中心朝上拿好。找到帶白色的邊塊，看它現在在哪一層。' },
      { t: 'demo', title: '在中層，白色朝前', text: '右面往上轉一下，它就會升到頂層，白色剛好朝上。', end: FLOWER, parts: [{ label: '送上頂層', alg: 'R' }], show: ['centers', 'whiteEdges'], focus: [5], start: { white: 23 } },
      { t: 'demo', title: '在中層，白色朝右', text: '和上面相反，改用前面往回轉一下。', end: FLOWER, parts: [{ label: '送上頂層', alg: "F'" }], show: ['centers', 'whiteEdges'], focus: [7], start: { white: 12 } },
      { t: 'demo', title: '在底層，白色朝下', text: '前面轉半圈，直接從底層翻到頂層。', end: FLOWER, parts: [{ label: '送上頂層', alg: 'F2' }], show: ['centers', 'whiteEdges'], focus: [7], start: { white: 28 } },
      { t: 'demo', title: '在頂層，但白色朝前', text: '方向反了。先轉前面讓它到中層，再用右面送回頂層，白色就會朝上。', end: FLOWER, parts: [{ label: '先到中層', alg: 'F' }, { label: '送上頂層', alg: 'R' }], show: ['centers'], showAt: [5, 1, 3], focus: [5], start: { white: 19 } },
      { t: 'demo', title: '上面已經有花瓣擋著', text: '直接轉會把右上方做好的花瓣擠掉。先轉頂層，把空位轉過來，再送上去。', end: FLOWER, parts: [{ label: '讓出空位', alg: 'U' }, { label: '送上頂層', alg: 'R' }], show: ['centers', 'whiteEdges'], focus: [5], start: { white: 23 } },
      { t: 'h', text: '第二段：翻到底下' },
      { t: 'demo', title: '側面顏色對到中心，再翻半圈', text: '看花瓣的側面是什麼顏色，轉頂層讓它對到同色的中心，然後把那一面轉半圈。', parts: [{ label: '對齊中心', alg: 'U' }, { label: '翻到底下', alg: 'F2' }], show: ['centers', 'whiteEdges'], focus: [28], home: true },
      { t: 'tip', title: '翻之前一定要看側面', text: '側面沒對到就翻下去，底下看起來是白色十字，但四個側面會是錯的，後面怎麼做都不會對。' },
      { t: 'practice', kind: 'full', text: '出一題完整打亂，從小花開始一步一步做。' },
    ],
  },
  {
    id: 'step2', part: 'seven', no: 2, stage: 1, title: '第一層角塊', brief: '只用一個公式：右手公式',
    blocks: [
      { t: 'p', text: '目標是把四個白色角塊放進底層的四個角，完成第一層。這一步只需要右手公式：`R U R\' U\'`。' },
      { t: 'demo', title: '先練右手公式', text: '右面上、頂層往左、右面下、頂層往右。連做 6 次會回到原樣，熟到不用想再往下看。', parts: [{ label: '右手公式 × 6', alg: times(6) }], start: { solved: true } },
      { t: 'h', text: '怎麼放' },
      { t: 'p', text: '在頂層找一個白色角塊，看它另外兩個顏色，把它轉到這兩個顏色中心之間的正上方，再把這個角落轉到自己的右前方。接著重複右手公式，直到它正確掉進去。' },
      { t: 'demo', title: '白色朝右：做 1 次', text: '最順的情況，一次就進去。', parts: [{ label: '右手公式 × 1', alg: times(1) }], show: FIRST, focus: [29], home: true, start: { white: 9 } },
      { t: 'demo', title: '白色朝上：做 3 次', text: '每做一次，角塊就會換一個方向。第三次方向剛好正確。', parts: [{ label: '右手公式 × 3', alg: times(3) }], show: FIRST, focus: [29], home: true, start: { white: 8 } },
      { t: 'demo', title: '白色朝前：做 5 次', text: '次數多一點，但不用背新的公式。中途底層會暫時亂掉，做完就會恢復。', parts: [{ label: '右手公式 × 5', alg: times(5) }], show: FIRST, focus: [29], home: true, start: { white: 20 } },
      { t: 'demo', title: '已經在洞裡，但方向不對', text: '不用拿出來，一樣重複右手公式，2 次或 4 次就會轉正。', parts: [{ label: '右手公式 × 2', alg: times(2) }], show: FIRST, focus: [29], home: true, start: { slot: 29, twisted: true } },
      { t: 'tip', title: '卡在別人的洞裡怎麼辦', text: '把那個洞轉到右前方，做一次右手公式，它就會被換到頂層，再照一般情況放。' },
      { t: 'practice', kind: 'corners', text: '白色十字已經做好，練習放四個角塊。' },
    ],
  },
  {
    id: 'step3', part: 'seven', no: 3, stage: 2, title: '第二層邊塊', brief: '往右插入、往左插入',
    blocks: [
      { t: 'p', text: '目標是把四個「不含黃色」的邊塊放進中層。做完這一步，下面兩層就都完成了。' },
      { t: 'p', text: '在頂層找一個沒有黃色的邊塊，轉頂層讓它側面的顏色對到同色中心，會排成一個 T 字。再看它朝上的顏色，決定要去右邊還是左邊。' },
      { t: 'demo', title: '要去右邊', text: '先把它往左撥開，再用右面和前面把它接回來。前四步是右手公式的變形，後四步換前面做。', parts: [{ label: '往右插入', alg: INSERT_RIGHT }], show: TWO, focus: [23], home: true, start: { edgeAt: 7, side: 'R' } },
      { t: 'demo', title: '要去左邊', text: '完全是鏡像：先往右撥開，再用左面和前面接回來。', parts: [{ label: '往左插入', alg: INSERT_LEFT }], show: TWO, focus: [21], home: true, start: { edgeAt: 7, side: 'L' } },
      { t: 'demo', title: '位置對，但兩色顛倒', text: '先做一次往右插入把它換出來，頂層轉半圈，再做一次就會放正。', parts: [{ label: '換出來', alg: INSERT_RIGHT }, { label: '轉半圈', alg: 'U2' }, { label: '重新放', alg: INSERT_RIGHT }], show: TWO, focus: [23], home: true, start: { slot: 23, twisted: true } },
      { t: 'tip', title: '頂層的邊塊全都有黃色', text: '代表缺的邊塊卡在中層。把它轉到右前方，隨便做一次往右插入，就能把它換到頂層。' },
      { t: 'practice', kind: 'middle', text: '第一層已經做好，練習放中層的四個邊塊。' },
    ],
  },
  {
    id: 'step4', part: 'seven', no: 4, stage: 3, title: '黃色十字', brief: '點、L 形、一字形，同一個公式',
    blocks: [
      { t: 'p', text: '目標是讓頂面出現黃色十字。只看頂面四個邊，角落和側面先不管。公式是 `F` 加右手公式再加 `F\'`。' },
      { t: 'demo', title: '一字形：做 1 次', text: '把黃色的線擺成橫的，再做公式。', parts: [{ label: '十字公式', alg: ALG.cross }], show: TWO, yellow: 'edges', start: { top: [3, 5] } },
      { t: 'demo', title: 'L 形：做 2 次', text: '把 L 放在左後方，像 9 點鐘的時針和分針。做一次會變成橫的一字形，再做一次就完成。', parts: [{ label: '十字公式', alg: ALG.cross }, { label: '再做一次', alg: ALG.cross }], show: TWO, yellow: 'edges', start: { top: [1, 3] } },
      { t: 'demo', title: '只有一個點：先做 1 次', text: '不用管角度，先做一次就會變成 L 形。把 L 轉到左後方，再做兩次。', parts: [{ label: '十字公式', alg: ALG.cross }, { label: 'L 轉到左後', alg: 'U2' }, { label: '再做兩次', alg: `${ALG.cross} ${ALG.cross}` }], show: TWO, yellow: 'edges', start: { top: [] } },
      { t: 'tip', title: '擺角度時只轉頂層', text: '不要整顆轉。只轉頂層 `U`，下面兩層才不會亂。' },
      { t: 'practice', kind: 'lastLayer', text: '前兩層已經做好，練習做出黃色十字。' },
    ],
  },
  {
    id: 'step5', part: 'seven', no: 5, stage: 4, title: '黃色面', brief: '小魚公式，做之前先看左前角',
    blocks: [
      { t: 'p', text: '目標是整個頂面都變成黃色。數一數頂面有幾個黃色角：只會有 0、1、2 或 4 個。不管幾個，都用小魚公式 `R U R\' U R U2 R\'`，差別只在做之前左前方那個角要怎麼擺。' },
      { t: 'demo', title: '1 個黃色角：魚頭放左前', text: '頂面像一條魚，黃色角是魚頭。把魚頭轉到左前方再做。右前角的黃色如果朝前，做一次就完成；如果不是，照同樣方法再做一次。', parts: [{ label: '小魚公式', alg: ALG.sune }], show: TWO, yellow: 'all', start: { corners: 1, at: 6 } },
      { t: 'demo', title: '0 個黃色角：左前角的黃色朝左', text: '轉頂層，直到左前角的黃色朝左，做一次就會變成一條魚。', parts: [{ label: '小魚公式', alg: ALG.sune }, { label: '魚頭轉到左前', alg: "U'" }, { label: '小魚公式', alg: ALG.sune }], show: TWO, yellow: 'all', start: { corners: 0, at: 38 } },
      { t: 'demo', title: '2 個黃色角：左前角的黃色朝前', text: '轉頂層，直到左前角的黃色朝自己，做一次就會變成一條魚。', parts: [{ label: '小魚公式', alg: ALG.sune }, { label: '魚頭已在左前，再做', alg: ALG.sune }, { label: '魚頭轉到左前', alg: 'U2' }, { label: '小魚公式', alg: ALG.sune }], show: TWO, yellow: 'all', start: { corners: 2, at: 18 } },
      { t: 'tip', title: '最多做三次', text: '每次做完都重新數黃色角、重新擺角度。如果做了四次以上還沒好，通常是某一次角度沒擺對。' },
      { t: 'practice', kind: 'yellowFace', text: '黃色十字已經做好，練習做出黃色面。' },
    ],
  },
  {
    id: 'step6', part: 'seven', no: 6, stage: 5, title: '頂層角塊歸位', brief: '找到車頭燈，放在左邊',
    blocks: [
      { t: 'p', text: '頂面都是黃色了，但側面還沒對。先看四個角：如果某一面的左右兩個角同色，就像一對車頭燈，代表這兩個角的相對位置是對的。' },
      { t: 'demo', title: '有車頭燈：放左邊，做 1 次', text: '轉頂層讓車頭燈在左邊，做 T 公式，右邊兩個角會互換。公式前四步就是右手公式。', parts: [{ label: 'T 公式', alg: ALG.tPerm }], focus: 'yellowCorners', start: { lights: ['L'] } },
      { t: 'demo', title: '沒有車頭燈：先做 1 次', text: '從任何角度先做一次 T 公式，就會出現車頭燈。把車頭燈轉到左邊，再做一次。', parts: [{ label: 'T 公式', alg: ALG.tPerm }, { label: '車頭燈轉到左邊', alg: 'U2' }, { label: 'T 公式', alg: ALG.tPerm }], focus: 'yellowCorners', start: { lights: [] } },
      { t: 'tip', title: '四面都有車頭燈就是完成', text: '這時轉一下頂層，讓四個角的顏色對到各面的中心，就可以進到最後一步。' },
      { t: 'practice', kind: 'permute', text: '黃色面已經做好，練習把角塊歸位。' },
    ],
  },
  {
    id: 'step7', part: 'seven', no: 7, stage: 6, title: '頂層邊塊歸位', brief: '最後一步：三個邊塊輪流換',
    blocks: [
      { t: 'p', text: '只剩頂層的邊塊還沒對。先找有沒有哪一面已經整面同色，把那一面放到後面，再看前面的邊塊要去右邊還是左邊。' },
      { t: 'demo', title: '前面的邊塊要去右邊', text: '前面這塊側面的顏色，和右面的中心一樣。', parts: [{ label: '三邊換（往右）', alg: ALG.uaPerm }], focus: 'yellowEdges', start: { front: 'R' } },
      { t: 'demo', title: '前面的邊塊要去左邊', text: '前面這塊側面的顏色，和左面的中心一樣。這個公式是上面那個倒過來做。', parts: [{ label: '三邊換（往左）', alg: ALG.ubPerm }], focus: 'yellowEdges', start: { front: 'L' } },
      { t: 'demo', title: '四面都還沒完成', text: '從任何角度先做一次，就會有一面完成。把完成的那一面轉到後面，再做一次。', parts: [{ label: '三邊換（往右）', alg: ALG.uaPerm }, { label: '完成面轉到後面', alg: "y'" }, { label: '三邊換（往右）', alg: ALG.uaPerm }], focus: 'yellowEdges', start: { noneDone: true } },
      { t: 'practice', kind: 'edgesOnly', text: '只剩頂層邊塊，做完就完成整顆方塊。' },
      { t: 'practice', kind: 'full', text: '七步都學完了。出一題完整打亂，從頭到尾解一次。', label: '從頭解一顆' },
    ],
  },
  {
    id: 'cfop', part: 'speed', title: '從七步法到 CFOP', brief: '把七步合併成四個階段',
    blocks: [
      { t: 'p', text: 'CFOP 是最多人用的速解法，名字是四個階段的字首：Cross 十字、F2L 前兩層、OLL 頂面同色、PLL 頂層歸位。它不是全新的方法，而是把你已經會的步驟合併。' },
      { t: 'list', items: ['第 1 步白色十字 → **Cross**：不做小花，直接在底層完成', '第 2 步角塊＋第 3 步邊塊 → **F2L**：角和邊配成一組，一次放進去', '第 4 步黃十字＋第 5 步黃色面 → **OLL**：一個公式讓頂面同色', '第 6 步換角＋第 7 步換邊 → **PLL**：一個公式全部歸位'] },
      { t: 'p', text: '用這套系統的解題程式隨機測試，七步法平均約 150 步，CFOP 平均約 60 步。步數少一半以上，是變快的主要原因。' },
      { t: 'h', text: '建議的學習順序' },
      { t: 'list', ordered: true, items: ['十字：練習不做小花，直接在底層完成', 'F2L：先熟基本四型，再學其他情況怎麼變成基本型', '兩段式 OLL：10 條公式，兩次解決頂面', '兩段式 PLL：6 條公式，兩次解決頂層', '最後才慢慢補完 57 條 OLL 和 21 條 PLL'] },
      { t: 'tip', title: '先求順，再求快', text: '慢慢轉、中間不停頓，比轉很快但一直停下來找塊更快完成。' },
    ],
  },
  {
    id: 'cross', part: 'speed', title: '底層直接做十字', brief: '任何打亂都能在 8 步內完成',
    blocks: [
      { t: 'p', text: '小花的做法每一片都要走兩趟。速解直接把白色邊塊送到底層，任何打亂都能在 8 步以內完成，平均不到 6 步。' },
      { t: 'demo', title: '一個 4 步的例子', text: '有一片已經在底層了。另外三片各用一步送下去，最後轉底層，四片一起對齊中心。', parts: [{ label: '三片送下去', alg: "L R' F" }, { label: '對齊中心', alg: 'D' }], show: ['centers', 'whiteEdges'], focus: 'whiteEdges', home: true, start: { crossMoves: 4 } },
      { t: 'h', text: '三個關鍵觀念' },
      { t: 'list', items: ['**相對位置對就好**：四個白邊彼此的順序正確，最後轉一次底層 `D` 就能全部對齊中心。', '**白色放底下**：一開始會不習慣看不到，但做完可以直接接 F2L，不用翻方塊。', '**先想好再動手**：比賽有 15 秒觀察時間，目標是把整個十字在腦中想完。'] },
      { t: 'practice', kind: 'full', method: 'cfop', text: '出一題完整打亂，用 CFOP 從十字開始。' },
      { t: 'link', to: 'lab', label: '到進階模擬看六種顏色的十字各要幾步' },
    ],
  },
  {
    id: 'f2l', part: 'speed', title: 'F2L：一次放一組', brief: '角塊和邊塊配成一對再放進洞',
    blocks: [
      { t: 'p', text: '每一組是一個白色角塊加一個中層邊塊，它們要放進同一個洞。不管一開始在哪裡，流程都是三段：帶到頂層並分開、在頂層配成一對、一起放進洞裡。' },
      { t: 'h', text: '基本四型' },
      { t: 'p', text: '所有情況最後都會變成這四種其中之一，先把它們練熟。' },
      { t: 'demo', title: '分開，往右面放', text: '角的白色朝側面，邊塊和它分開。', parts: [{ label: '放進去', alg: "(R U R')" }], show: TWO, focus: [29, 23], home: true },
      { t: 'demo', title: '分開，往前面放', text: '上一種的鏡像，改用前面。', parts: [{ label: '放進去', alg: "(F' U' F)" }], show: TWO, focus: [29, 23], home: true },
      { t: 'demo', title: '已經配好，往右面放', text: '角和邊同色相連，像一塊 2×1。先讓開，再一起放進去。', parts: [{ label: '放進去', alg: "U (R U' R')" }], show: TWO, focus: [29, 23], home: true },
      { t: 'demo', title: '已經配好，往前面放', text: '上一種的鏡像。', parts: [{ label: '放進去', alg: "U' (F' U F)" }], show: TWO, focus: [29, 23], home: true },
      { t: 'h', text: '把別的情況變成基本型' },
      { t: 'demo', title: '白色朝上的例子', text: '先把角的白色轉到側面，後面三步就是「分開，往右面放」。', parts: [{ label: '白色轉到側面', alg: "(R U2 R') U'" }, { label: '基本型', alg: "(R U R')" }], show: TWO, focus: [29, 23], home: true, start: { white: 8 } },
      { t: 'tip', title: '先理解，不要硬背 41 條', text: '看公式庫的每一種情況時，注意它在哪一步變成基本型。看懂之後，多半不用背也做得出來。' },
      { t: 'practice', kind: 'corners', method: 'cfop', text: '白色十字已經做好，練習四組 F2L。' },
      { t: 'link', to: 'algs/f2l', label: '看 41 種 F2L 情況' },
    ],
  },
  {
    id: 'oll', part: 'speed', title: 'OLL：頂面同色', brief: '先學兩段式的 10 條',
    blocks: [
      { t: 'p', text: '前兩層完成後，用一個公式讓整個頂面同色。總共有 57 種情況，但不用一次背完：先分兩段做，只要 10 條公式。' },
      { t: 'h', text: '第一段：做出十字' },
      { t: 'demo', title: '一字形', text: '和新手的十字公式一樣。', parts: [{ label: '一字變十字', alg: "F (R U R' U') F'" }], show: TWO, yellow: 'edges', start: { top: [3, 5] } },
      { t: 'demo', title: 'L 形', text: '小寫 `f` 是前面兩片一起轉，一次就能變成十字。L 要放在右前方。', parts: [{ label: 'L 變十字', alg: "f (R U R' U') f'" }], show: TWO, yellow: 'edges', start: { top: [5, 7] } },
      { t: 'demo', title: '只有一個點', text: '把上面兩個公式接起來做。', parts: [{ label: '點變十字', alg: "F (R U R' U') F' f (R U R' U') f'" }], show: TWO, yellow: 'edges', start: { top: [] } },
      { t: 'h', text: '第二段：翻四個角' },
      { t: 'p', text: '十字完成後，角的方向只剩 7 種。小魚你已經會了，另外 6 種在公式庫的「十字型」分類。' },
      { t: 'demo', title: '左小魚', text: '小魚公式倒過來做，用在另一個方向的魚。', parts: [{ label: '左小魚', alg: "(R U2 R') (U' R U' R')" }], show: TWO, yellow: 'all', start: { corners: 1 } },
      { t: 'demo', title: '雙車燈', text: '前後兩面各有一對黃色車燈。', parts: [{ label: '雙車燈', alg: "(R U2 R') (U' R U R') (U' R U' R')" }], show: TWO, yellow: 'all', start: { corners: 0, yellowLights: ['F', 'B'] } },
      { t: 'practice', kind: 'lastLayer', method: 'cfop', twoLook: true, text: '前兩層已經做好，用兩段式練 OLL 和 PLL。' },
      { t: 'link', to: 'algs/oll', label: '看 57 種 OLL 情況' },
    ],
  },
  {
    id: 'pll', part: 'speed', title: 'PLL：頂層歸位', brief: '先學兩段式的 6 條',
    blocks: [
      { t: 'p', text: '頂面同色後，用一個公式把頂層所有的塊換到正確位置。總共 21 種。兩段式先換角、再換邊，只要 6 條。' },
      { t: 'h', text: '第一段：換角' },
      { t: 'demo', title: '有車頭燈：T 排列', text: '車頭燈放左邊。你在新手第 6 步已經學過。', parts: [{ label: 'T 排列', alg: ALG.tPerm }], focus: 'yellowCorners', start: { lights: ['L'] } },
      { t: 'demo', title: '沒有車頭燈：Y 排列', text: '斜對角的兩個角互換，一次就能完成，不用做兩次 T。', parts: [{ label: 'Y 排列', alg: "F (R U' R' U') (R U R') F' (R U R' U') (R' F R F')" }], focus: 'yellowCorners', start: { lights: [] } },
      { t: 'h', text: '第二段：換邊' },
      { t: 'p', text: '往右換和往左換你已經會了，再加兩種四邊互換，都只用到中間直排 `M` 和頂層。' },
      { t: 'demo', title: 'H 排列：和對面互換', text: '四個邊塊都要去正對面。', parts: [{ label: 'H 排列', alg: 'M2 U M2 U2 M2 U M2' }], focus: 'yellowEdges', start: { noneDone: true } },
      { t: 'demo', title: 'Z 排列：和隔壁互換', text: '四個邊塊兩兩和隔壁互換。', parts: [{ label: 'Z 排列', alg: "(M' U M2 U) (M2 U M') (U2 M2 U')" }], focus: 'yellowEdges', start: { noneDone: true } },
      { t: 'practice', kind: 'permute', method: 'cfop', twoLook: true, text: '頂面已經同色，練習兩段式 PLL。' },
      { t: 'link', to: 'algs/pll', label: '看 21 種 PLL 情況' },
    ],
  },
];
