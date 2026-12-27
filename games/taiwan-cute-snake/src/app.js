import { createStorage, DEFAULT_SETTINGS } from './storage.js';

const HEAD_COLORS = [
  { id: 'matcha', name: '抹茶綠', hex: '#52b788' },
  { id: 'sakura', name: '櫻花粉', hex: '#ff8fab' },
  { id: 'milk', name: '珍奶米', hex: '#e2a86b' },
  { id: 'sky', name: '晴空藍', hex: '#5fa8d3' },
  { id: 'taro', name: '芋頭紫', hex: '#9b72cf' },
  { id: 'coral', name: '蜜桃橘', hex: '#ff8c61' },
];

const ACCESSORIES = [
  { id: 'none', name: '無配件', icon: '🙂', achId: null },
  { id: 'bow', name: '蝴蝶結', icon: '🎀', achId: 'score100' },
  { id: 'sunglasses', name: '墨鏡', icon: '🕶️', achId: 'fever' },
  { id: 'bear_ears', name: '台灣黑熊耳飾', icon: '🐻', achId: 'all5snakes' },
  { id: 'boba_hat', name: '珍奶頭飾', icon: '🧋', achId: 'night50' },
  { id: 'crown', name: '閃耀小皇冠', icon: '👑', achId: 'score500' },
];

const FANCY_PATTERNS = [
  { id: 'rainbow', name: '漸層彩虹' },
  { id: 'sakura_grad', name: '粉櫻漸層' },
  { id: 'mint_cream', name: '薄荷奶油' },
  { id: 'lavender', name: '薰衣草夢幻' },
  { id: 'peach_tea', name: '蜜桃奶茶' },
  { id: 'sky_blue', name: '晴空蔚藍' },
];

const TAIWAN_SNAKES = [
  {
    id: 'tw_green',
    name: '青竹絲',
    latin: 'Trimeresurus stejnegeri',
    badge: '台灣常見毒蛇・樹棲',
    headId: 'matcha',
    headTint: '#3bb155',
    appearance: '全身翠綠色，體側常有一條明顯的白線或磚紅細線，三角形頭部搭配琥珀色眼睛。',
    habitat: '全台低至中海拔山區、溪流旁竹林、果園與灌木叢。',
    habit: '夜行性且擅長攀爬，常捲曲停在枝葉間靜待獵物，性格相對安靜不主動攻擊。',
    conservation: '生態指標物種，可控制蛙類與鼠類數量；在野外遇到時保持距離靜靜離開即可。',
  },
  {
    id: 'tw_krait',
    name: '雨傘節',
    latin: 'Bungarus multicinctus',
    badge: '台灣六大毒蛇・夜行',
    headId: 'sky',
    headTint: '#2b2d42',
    appearance: '招牌的黑白相間寬環帶花紋，背脊略微隆起，Q版化後像戴著條紋圍巾的小萌蛇。',
    habitat: '平地至低海拔農田、水溝、溪流邊與草叢附近。',
    habit: '主要在夜間活動，白天多躲在陰暗縫隙，其實個性相當害羞膽小。',
    conservation: '屬於生態系重要掠食者，夜間行經水邊草叢穿著長靴並開啟手電筒即可安心共存。',
  },
  {
    id: 'tw_habu',
    name: '百步蛇',
    latin: 'Deinagkistrodon acutus',
    badge: '台灣文化象徵・山林',
    headId: 'milk',
    headTint: '#9c6644',
    appearance: '溫暖土褐色底色，身體兩側排列著極具辨識度的深褐色三角形斑紋，吻端微微上翹。',
    habitat: '台灣中低海拔原始森林、落葉堆與較潮濕的山坡地。',
    habit: '偽裝能力極佳，擅長伏擊，多半在黃昏與夜間活動。',
    conservation: '珍貴的原生保育類蛇種，在排灣族與魯凱族文化中是神聖的祖靈象徵。',
  },
  {
    id: 'tw_tortoise',
    name: '龜殼花',
    latin: 'Protobothrops mucrosquamatus',
    badge: '台灣常見蛇種・低海拔',
    headId: 'coral',
    headTint: '#b08956',
    appearance: '黃褐或灰褐色鱗片上，排列著彷彿龜殼花紋般的深褐色波浪狀斑塊。',
    habitat: '全台平地到中海拔地區，常見於草叢、農舍周邊與步道邊。',
    habit: '以鼠類與小型鳥類為主食，夜間活躍，是維護農田鼠害平衡的好幫手。',
    conservation: '不屬於攻擊性高的動物，遇見時切勿驚擾或驅趕，給彼此安全空間。',
  },
  {
    id: 'tw_king',
    name: '王錦蛇',
    latin: 'Elaphe carinata',
    badge: '無毒大帥哥・臭青公',
    headId: 'matcha',
    headTint: '#7f8a3c',
    appearance: '橄欖黃褐色搭配深黑網格邊框，額頭紋路常像「王」字，體型修長威風。',
    habitat: '低至中海拔山區、草地、農園及開闊林緣。',
    habit: '日行性無毒蛇，受驚時會釋放氣味（俗稱臭青公），也會幫忙捕食其他蛇類與老鼠。',
    conservation: '對人類沒有毒害，是大自然裡相當帥氣的「森林清道夫」之一。',
  },
];

const BG_THEMES = [
  { id: 'dune', name: '沙丘系（暖沙波紋）' },
  { id: 'grass', name: '清新草地' },
  { id: 'wood', name: '溫暖木紋餐桌' },
  { id: 'checker', name: '簡約棋盤格' },
];

const FOOD_THEMES = [
  {
    id: 'nightmarket',
    name: '台灣夜市小吃',
    items: [
      { emoji: '🧋', label: '珍珠奶茶', score: 30 },
      { emoji: '🍗', label: '脆皮雞排', score: 25 },
      { emoji: '🥭', label: '芒果冰', score: 25 },
      { emoji: '🧈', label: '臭豆腐', score: 20 },
      { emoji: '🥟', label: '小籠包', score: 15 },
    ],
  },
  {
    id: 'fruit',
    name: '鮮甜水果',
    items: [
      { emoji: '🍓', label: '草莓', score: 15 },
      { emoji: '🍉', label: '西瓜', score: 20 },
      { emoji: '🥭', label: '愛文芒果', score: 25 },
      { emoji: '🍍', label: '鳳梨', score: 30 },
    ],
  },
  {
    id: 'veggie',
    name: '健康蔬菜',
    items: [
      { emoji: '🥕', label: '胡蘿蔔', score: 15 },
      { emoji: '🥦', label: '花椰菜', score: 20 },
      { emoji: '🌽', label: '玉米', score: 25 },
      { emoji: '🎃', label: '南瓜', score: 30 },
    ],
  },
  {
    id: 'candy',
    name: '糖果餅乾',
    items: [
      { emoji: '🍩', label: '甜甜圈', score: 15 },
      { emoji: '🧁', label: '杯子蛋糕', score: 20 },
      { emoji: '🍪', label: '奶油餅乾', score: 25 },
      { emoji: '🍰', label: '草莓蛋糕', score: 30 },
    ],
  },
  { id: 'mixed', name: '綜合隨機模式', items: [] },
];

const DIFFICULTIES = [
  { id: 'easy', name: '簡單', grid: 16, comboMs: 6500, obsCount: 4 },
  { id: 'normal', name: '普通', grid: 18, comboMs: 5000, obsCount: 8 },
  { id: 'hard', name: '困難', grid: 20, comboMs: 3900, obsCount: 12 },
];

const SPEEDS = [
  { id: 'slow', name: '慢速', ms: 200 },
  { id: 'medium', name: '中速', ms: 138 },
  { id: 'fast', name: '快速', ms: 92 },
];

const ACHIEVEMENTS = [
  { id: 'score100', name: '初試啼聲', desc: '單局達 100 分', reward: '蝴蝶結', icon: '🎀' },
  { id: 'fever', name: '狂熱小達人', desc: '觸發狂熱模式', reward: '墨鏡', icon: '🕶️' },
  { id: 'all5snakes', name: '生態小百科', desc: '集齊 5 種台灣蛇種', reward: '台灣黑熊耳飾', icon: '🐻' },
  { id: 'night50', name: '夜市吃貨王', desc: '夜市小吃累計 50 份', reward: '珍奶頭飾', icon: '🧋' },
  { id: 'score500', name: '貪食傳說', desc: '單局達 500 分', reward: '閃耀小皇冠', icon: '👑' },
];

const BUILTIN_PRESETS = [
  {
    id: 'beginner',
    name: '新手休閒組合',
    emoji: '🌱',
    desc: '青竹絲・草地・夜市・簡單慢速',
    settings: {
      headColor: 'matcha', pattern: 'tw_green', bgTheme: 'grass',
      foodTheme: 'nightmarket', difficulty: 'easy', speed: 'slow',
      obstacles: false, sound: false, vibrate: true,
    },
  },
  {
    id: 'nighttour',
    name: '台灣夜市巡禮',
    emoji: '🏮',
    desc: '百步蛇・木紋桌・夜市・普通中速',
    settings: {
      headColor: 'milk', pattern: 'tw_habu', bgTheme: 'wood',
      foodTheme: 'nightmarket', difficulty: 'normal', speed: 'medium',
      obstacles: false, sound: false, vibrate: true,
    },
  },
  {
    id: 'dunechallenge',
    name: '極速沙丘挑戰',
    emoji: '🏜️',
    desc: '龜殼花・沙丘・障礙開・困難快速',
    settings: {
      headColor: 'coral', pattern: 'tw_tortoise', bgTheme: 'dune',
      foodTheme: 'mixed', difficulty: 'hard', speed: 'fast',
      obstacles: true, sound: false, vibrate: true,
    },
  },
];

const ALL_MIXED_FOODS = FOOD_THEMES
  .filter((t) => t.id !== 'mixed')
  .flatMap((t) => t.items.map((item) => ({ ...item, isNightMarket: t.id === 'nightmarket' })));

// Storage init
const storage = createStorage();
const store = storage.load();
let settings = store.settings;
const savedPresets = store.presets;
const progress = store.progress;
let leaderboard = store.leaderboard;

function ensureValidAccessory() {
  const acc = ACCESSORIES.find((a) => a.id === settings.accessory);
  if (!acc || (acc.achId && !progress.achievements[acc.achId])) {
    settings.accessory = 'none';
  }
}
ensureValidAccessory();

// DOM helper
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

// Audio synthesizer
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

function playTone(freq, dur = 0.08, type = 'sine', gainVal = 0.09, slideTo = null) {
  if (!settings.sound) return;
  try {
    ensureAudio();
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur + 0.02);
  } catch {}
}

const SFX = {
  eat: () => playTone(520, 0.09, 'triangle', 0.1, 780),
  gold: () => {
    playTone(660, 0.09, 'triangle', 0.11, 880);
    setTimeout(() => playTone(990, 0.14, 'sine', 0.11, 1320), 70);
  },
  potion: () => playTone(640, 0.12, 'sine', 0.09, 360),
  fever: () => [523, 659, 784, 1046].forEach((f, idx) => setTimeout(() => playTone(f, 0.14, 'triangle', 0.11), idx * 65)),
  crash: () => playTone(220, 0.25, 'sawtooth', 0.08, 72),
  click: () => playTone(460, 0.04, 'sine', 0.05),
};

function triggerHaptic(ms = 25, shake = false) {
  if (!settings.vibrate) return;
  if (navigator.vibrate) {
    try { navigator.vibrate(ms); } catch {}
  }
  if (shake) {
    const frame = document.getElementById('canvasFrame');
    frame.classList.remove('shake');
    void frame.offsetWidth;
    frame.classList.add('shake');
  }
}

let toastTimer = null;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

const getHeadColorHex = () => (HEAD_COLORS.find((c) => c.id === settings.headColor)?.hex || '#52b788');
const getPatternInfo = (id = settings.pattern) =>
  TAIWAN_SNAKES.find((s) => s.id === id) || FANCY_PATTERNS.find((p) => p.id === id) || TAIWAN_SNAKES[0];
const getDifficultyInfo = () => DIFFICULTIES.find((d) => d.id === settings.difficulty) || DIFFICULTIES[0];
const getSpeedInfo = () => SPEEDS.find((s) => s.id === settings.speed) || SPEEDS[0];
const getBgName = () => BG_THEMES.find((b) => b.id === settings.bgTheme)?.name || '清新草地';
const getFoodThemeName = () => FOOD_THEMES.find((f) => f.id === settings.foodTheme)?.name || '台灣夜市小吃';

// Canvas drawing helpers
function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx, size, gridCount, themeId) {
  const cell = size / gridCount;
  if (themeId === 'dune') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#fae2b8');
    grad.addColorStop(1, '#efc585');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(196, 141, 68, 0.22)';
    ctx.lineWidth = Math.max(1.5, cell * 0.14);
    for (let y = cell * 0.6; y < size + cell; y += cell * 1.4) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const wave = Math.sin((x / size) * Math.PI * 4 + y * 0.05) * (cell * 0.22);
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(166, 118, 52, 0.1)';
    for (let gx = 0; gx < gridCount; gx++) {
      for (let gy = 0; gy < gridCount; gy++) {
        ctx.beginPath();
        ctx.arc((gx + 0.5) * cell, (gy + 0.5) * cell, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (themeId === 'grass') {
    for (let gx = 0; gx < gridCount; gx++) {
      for (let gy = 0; gy < gridCount; gy++) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? '#c3ebb0' : '#b2e19c';
        ctx.fillRect(gx * cell, gy * cell, cell + 0.5, cell + 0.5);
        if ((gx * 7 + gy * 13) % 11 === 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.beginPath();
          ctx.arc((gx + 0.28) * cell, (gy + 0.3) * cell, cell * 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (themeId === 'wood') {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#e2b688');
    grad.addColorStop(1, '#d19e6a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    for (let r = 0; r < gridCount; r++) {
      ctx.fillStyle = r % 2 === 0 ? 'rgba(128, 76, 36, 0.07)' : 'rgba(255, 232, 200, 0.07)';
      ctx.fillRect(0, r * cell, size, cell);
      ctx.strokeStyle = 'rgba(120, 72, 30, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, r * cell);
      ctx.lineTo(size, r * cell);
      ctx.stroke();
    }
  } else {
    for (let gx = 0; gx < gridCount; gx++) {
      for (let gy = 0; gy < gridCount; gy++) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? '#f8fafc' : '#e6eef7';
        ctx.fillRect(gx * cell, gy * cell, cell + 0.5, cell + 0.5);
      }
    }
  }
}

function drawBodySegment(ctx, x, y, r, index, total, patternId, fever = false) {
  ctx.save();
  if (fever) {
    ctx.shadowColor = '#ffd43b';
    ctx.shadowBlur = r * 1.1;
  }
  const t = total > 1 ? index / (total - 1) : 0;

  if (patternId === 'rainbow') {
    ctx.fillStyle = `hsl(${(index * 28 + Date.now() * 0.04) % 360}, 85%, 64%)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'sakura_grad') {
    ctx.fillStyle = `hsl(${342 + t * 14}, 92%, ${74 + t * 10}%)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'mint_cream') {
    ctx.fillStyle = `hsl(${158 - t * 22}, 65%, ${56 + t * 20}%)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'lavender') {
    ctx.fillStyle = `hsl(${268 + t * 16}, 62%, ${66 + t * 16}%)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'peach_tea') {
    ctx.fillStyle = `hsl(${24 - t * 8}, 86%, ${67 + t * 15}%)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'sky_blue') {
    ctx.fillStyle = `hsl(${206 + t * 8}, 82%, ${60 + t * 20}%)`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'tw_green') {
    ctx.fillStyle = '#38b04d';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(x, y + r * 0.42, r * 0.28, 0, Math.PI * 2); ctx.fill();
  } else if (patternId === 'tw_krait') {
    ctx.fillStyle = index % 2 === 0 ? '#232825' : '#f7f7f2';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (patternId === 'tw_habu') {
    ctx.fillStyle = '#b48055';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5c3416';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.65);
    ctx.lineTo(x + r * 0.58, y + r * 0.4);
    ctx.lineTo(x - r * 0.58, y + r * 0.4);
    ctx.closePath();
    ctx.fill();
  } else if (patternId === 'tw_tortoise') {
    ctx.fillStyle = '#c8a36d';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#593c23';
    ctx.beginPath();
    ctx.arc(x - r * 0.2, y - r * 0.12, r * 0.36, 0, Math.PI * 2);
    ctx.arc(x + r * 0.26, y + r * 0.2, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#8b9642';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#32381c';
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.22, y - r * 0.25, r * 0.32, r * 0.2, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCuteHead(ctx, x, y, r, dir, opts = {}) {
  const { headColor = '#52b788', accessory = 'none', isDead = false, tongueOut = false, fever = false } = opts;
  const rot = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir] ?? 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (fever) {
    ctx.shadowColor = '#ffd43b';
    ctx.shadowBlur = r * 1.4;
  }

  if (tongueOut && !isDead) {
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.85, 0);
    ctx.lineTo(r * 1.45, 0);
    ctx.moveTo(r * 1.45, 0);
    ctx.lineTo(r * 1.72, -r * 0.24);
    ctx.moveTo(r * 1.45, 0);
    ctx.lineTo(r * 1.72, r * 0.24);
    ctx.stroke();
  }

  if (accessory === 'bear_ears') {
    [-1, 1].forEach((side) => {
      ctx.fillStyle = '#2d2424';
      ctx.beginPath(); ctx.arc(-r * 0.32, side * r * 0.86, r * 0.38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffccd5';
      ctx.beginPath(); ctx.arc(-r * 0.32, side * r * 0.86, r * 0.18, 0, Math.PI * 2); ctx.fill();
    });
  }

  ctx.fillStyle = headColor;
  ctx.beginPath(); ctx.ellipse(r * 0.04, 0, r * 1.12, r * 1.0, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(-r * 0.18, -r * 0.32, r * 0.45, r * 0.24, -0.35, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(255, 130, 160, 0.72)';
  ctx.beginPath();
  ctx.ellipse(r * 0.38, -r * 0.58, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.38, r * 0.58, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  [-1, 1].forEach((side) => {
    const ex = r * 0.25;
    const ey = side * r * 0.44;
    if (isDead) {
      ctx.strokeStyle = '#2d2424';
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.lineCap = 'round';
      const s = r * 0.22;
      ctx.beginPath();
      ctx.moveTo(ex - s, ey - s); ctx.lineTo(ex + s, ey + s);
      ctx.moveTo(ex + s, ey - s); ctx.lineTo(ex - s, ey + s);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#241c1a';
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex + r * 0.08, ey - r * 0.08, r * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(ex - r * 0.06, ey + r * 0.07, r * 0.045, 0, Math.PI * 2); ctx.fill();
    }
  });

  ctx.fillStyle = 'rgba(45,30,25,0.45)';
  ctx.beginPath();
  ctx.arc(r * 0.85, -r * 0.16, r * 0.06, 0, Math.PI * 2);
  ctx.arc(r * 0.85, r * 0.16, r * 0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  if (accessory === 'bow') {
    ctx.save();
    ctx.translate(-r * 0.42, -r * 0.72);
    ctx.rotate(-0.45);
    ctx.fillStyle = '#ff5c8a';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, 0, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.24, 0, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (accessory === 'sunglasses') {
    ctx.fillStyle = '#1f2933';
    drawRoundedRect(ctx, r * 0.06, -r * 0.76, r * 0.4, r * 0.62, r * 0.12); ctx.fill();
    drawRoundedRect(ctx, r * 0.06, r * 0.14, r * 0.4, r * 0.62, r * 0.12); ctx.fill();
    ctx.fillRect(r * 0.18, -r * 0.16, r * 0.12, r * 0.32);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(r * 0.12, -r * 0.64, r * 0.08, r * 0.25);
    ctx.fillRect(r * 0.12, r * 0.26, r * 0.08, r * 0.25);
  } else if (accessory === 'boba_hat') {
    ctx.save();
    ctx.translate(-r * 0.52, 0);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#f3d5b5';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.32);
    ctx.lineTo(r * 0.28, -r * 0.32);
    ctx.lineTo(r * 0.2, r * 0.22);
    ctx.lineTo(-r * 0.2, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a2c2a';
    ctx.beginPath();
    ctx.arc(-r * 0.08, r * 0.1, r * 0.06, 0, Math.PI * 2);
    ctx.arc(r * 0.07, r * 0.12, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(r * 0.04, -r * 0.62, r * 0.08, r * 0.36);
    ctx.restore();
  } else if (accessory === 'crown') {
    ctx.save();
    ctx.translate(-r * 0.55, 0);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = '#d98a00';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, r * 0.18);
    ctx.lineTo(-r * 0.46, -r * 0.28);
    ctx.lineTo(-r * 0.16, -r * 0.05);
    ctx.lineTo(0, -r * 0.42);
    ctx.lineTo(r * 0.16, -r * 0.05);
    ctx.lineTo(r * 0.46, -r * 0.28);
    ctx.lineTo(r * 0.4, r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff5c8a';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function buildDexInfoRow(label, text) {
  const row = el('div');
  row.appendChild(el('b', '', `${label}：`));
  row.appendChild(document.createTextNode(text));
  return row;
}

function renderPreview() {
  const canvas = document.getElementById('previewCanvas');
  const ctx = canvas.getContext('2d');
  drawBackground(ctx, Math.max(canvas.width, canvas.height), 8, settings.bgTheme);
  const r = 20;
  for (let i = 4; i >= 1; i--) {
    drawBodySegment(ctx, 210 - i * 33, canvas.height / 2 + Math.sin(i * 0.9) * 8, r * 0.92, i, 5, settings.pattern, false);
  }
  drawCuteHead(ctx, 214, canvas.height / 2, r * 1.02, 'right', {
    headColor: getHeadColorHex(),
    accessory: settings.accessory,
    tongueOut: true,
  });

  const pat = getPatternInfo();
  const hc = HEAD_COLORS.find((c) => c.id === settings.headColor)?.name || '';
  const acc = ACCESSORIES.find((a) => a.id === settings.accessory)?.name || '無配件';
  document.getElementById('previewName').textContent = `${pat.name} · ${hc}小蛇（${acc}）`;
  document.getElementById('previewMeta').textContent =
    `桌布：${getBgName()} ｜ 食物：${getFoodThemeName()} ｜ ${getDifficultyInfo().name}・${getSpeedInfo().name}${settings.obstacles ? '・含障礙物' : ''}`;
  const unlockedCount = ACHIEVEMENTS.filter((a) => progress.achievements[a.id]).length;
  document.getElementById('previewStats').textContent = `已解鎖配件 ${unlockedCount} / ${ACHIEVEMENTS.length}`;
}

function renderSetupUI() {
  // Built-in presets
  const presetGrid = document.getElementById('builtinPresets');
  clear(presetGrid);
  BUILTIN_PRESETS.forEach((p) => {
    const btn = el('button', 'preset-btn');
    btn.type = 'button';
    btn.appendChild(el('div', 'p-title', `${p.emoji} ${p.name}`));
    btn.appendChild(el('div', 'p-desc', p.desc));
    btn.addEventListener('click', () => {
      Object.assign(settings, p.settings);
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
      showToast(`已套用「${p.name}」`);
    });
    presetGrid.appendChild(btn);
  });

  // Saved custom presets
  const savedList = document.getElementById('savedPresetsList');
  clear(savedList);
  savedPresets.forEach((sp, idx) => {
    const chip = el('div', 'saved-chip');
    const applyBtn = el('button', 'apply', `⭐ ${sp.name}`);
    applyBtn.type = 'button';
    applyBtn.addEventListener('click', () => {
      Object.assign(settings, DEFAULT_SETTINGS, sp.settings);
      ensureValidAccessory();
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
      showToast(`已套用我的範例「${sp.name}」`);
    });
    const delBtn = el('button', 'del', '×');
    delBtn.type = 'button';
    delBtn.title = '刪除範例';
    delBtn.addEventListener('click', () => {
      savedPresets.splice(idx, 1);
      storage.scheduleSave();
      renderSetupUI();
      showToast(`已刪除「${sp.name}」`);
    });
    chip.appendChild(applyBtn);
    chip.appendChild(delBtn);
    savedList.appendChild(chip);
  });

  // Head colors
  const colorRow = document.getElementById('headColorRow');
  clear(colorRow);
  HEAD_COLORS.forEach((c) => {
    const dot = el('button', `color-dot hc-${c.id}${settings.headColor === c.id ? ' active' : ''}`);
    dot.type = 'button';
    dot.title = c.name;
    dot.setAttribute('aria-label', c.name);
    dot.addEventListener('click', () => {
      settings.headColor = c.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    colorRow.appendChild(dot);
  });

  // Accessories
  const accRow = document.getElementById('accessoryRow');
  clear(accRow);
  ACCESSORIES.forEach((a) => {
    const unlocked = !a.achId || !!progress.achievements[a.achId];
    const btn = el('button', `chip${settings.accessory === a.id ? ' active' : ''}${unlocked ? '' : ' locked'}`);
    btn.type = 'button';
    btn.appendChild(el('span', '', unlocked ? a.icon : '🔒'));
    btn.appendChild(el('span', '', a.name));
    btn.addEventListener('click', () => {
      if (!unlocked) {
        const ach = ACHIEVEMENTS.find((x) => x.id === a.achId);
        showToast(`尚未解鎖！達成「${ach?.name || '成就'}」即可獲得`);
        return;
      }
      settings.accessory = a.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    accRow.appendChild(btn);
  });

  // Fancy patterns
  const fancyRow = document.getElementById('fancyPatternRow');
  clear(fancyRow);
  FANCY_PATTERNS.forEach((p) => {
    const btn = el('button', `chip${settings.pattern === p.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.appendChild(el('span', `swatch sw-${p.id}`));
    btn.appendChild(el('span', '', p.name));
    btn.addEventListener('click', () => {
      settings.pattern = p.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    fancyRow.appendChild(btn);
  });

  // Taiwan snakes
  const twRow = document.getElementById('twPatternRow');
  clear(twRow);
  TAIWAN_SNAKES.forEach((s) => {
    const played = progress.twSnakesPlayed.includes(s.id);
    const btn = el('button', `chip tw${settings.pattern === s.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.appendChild(el('span', `swatch sw-${s.id}`));
    btn.appendChild(el('span', '', `${s.name}${played ? ' ✓' : ''}`));
    btn.addEventListener('click', () => {
      settings.pattern = s.id;
      settings.headColor = s.headId;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    twRow.appendChild(btn);
  });
  document.getElementById('twProgress').textContent = `已遊玩 ${progress.twSnakesPlayed.length}/5`;

  // Inline Field Guide card
  const dexCard = document.getElementById('inlineDexCard');
  clear(dexCard);
  const activeTw = TAIWAN_SNAKES.find((s) => s.id === settings.pattern);
  if (activeTw) {
    dexCard.classList.add('show');
    const head = el('div', 'dex-header');
    const title = el('div', 'dex-title', `🐍 台灣蛇種生態圖鑑小卡：${activeTw.name}`);
    title.appendChild(el('span', 'dex-latin', activeTw.latin));
    head.appendChild(title);
    head.appendChild(el('div', 'dex-tag', activeTw.badge));
    const grid = el('div', 'dex-grid');
    grid.appendChild(buildDexInfoRow('外觀特徵', activeTw.appearance));
    grid.appendChild(buildDexInfoRow('棲息地', activeTw.habitat));
    grid.appendChild(buildDexInfoRow('習性', activeTw.habit));
    grid.appendChild(buildDexInfoRow('保育知識', activeTw.conservation));
    dexCard.appendChild(head);
    dexCard.appendChild(grid);
  } else {
    dexCard.classList.remove('show');
  }

  // Background themes
  const bgRow = document.getElementById('bgThemeRow');
  clear(bgRow);
  BG_THEMES.forEach((b) => {
    const btn = el('button', `chip${settings.bgTheme === b.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.appendChild(el('span', `swatch sw-${b.id}`));
    btn.appendChild(el('span', '', b.name));
    btn.addEventListener('click', () => {
      settings.bgTheme = b.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    bgRow.appendChild(btn);
  });

  // Food themes
  const foodRow = document.getElementById('foodThemeRow');
  clear(foodRow);
  FOOD_THEMES.forEach((f) => {
    const btn = el('button', `chip${settings.foodTheme === f.id ? ' active' : ''}`, f.name);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      settings.foodTheme = f.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    foodRow.appendChild(btn);
  });
  const ft = FOOD_THEMES.find((f) => f.id === settings.foodTheme);
  document.getElementById('foodLegend').textContent = ft.id === 'mixed'
    ? '隨機出現夜市小吃、水果、蔬菜與糖果餅乾，分數依各品項 15～30 分計算！'
    : `品項分數：${ft.items.map((i) => `${i.emoji} ${i.label} +${i.score}`).join(' ｜ ')}`;

  // Difficulty & Speed
  const diffRow = document.getElementById('difficultyRow');
  clear(diffRow);
  DIFFICULTIES.forEach((d) => {
    const btn = el('button', `chip${settings.difficulty === d.id ? ' active' : ''}`, d.name);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      settings.difficulty = d.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    diffRow.appendChild(btn);
  });

  const speedRow = document.getElementById('speedRow');
  clear(speedRow);
  SPEEDS.forEach((s) => {
    const btn = el('button', `chip${settings.speed === s.id ? ' active' : ''}`, s.name);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      settings.speed = s.id;
      storage.scheduleSave();
      SFX.click();
      renderSetupUI();
    });
    speedRow.appendChild(btn);
  });

  document.getElementById('toggleObstacles').checked = !!settings.obstacles;
  document.getElementById('toggleSound').checked = !!settings.sound;
  document.getElementById('toggleVibrate').checked = !!settings.vibrate;

  // Achievements grid
  const achGrid = document.getElementById('achMiniGrid');
  clear(achGrid);
  ACHIEVEMENTS.forEach((a) => {
    const ok = !!progress.achievements[a.id];
    const div = el('div', `ach-badge${ok ? ' unlocked' : ''}`);
    div.appendChild(el('div', 'icon', ok ? a.icon : '🔒'));
    const info = el('div');
    info.appendChild(el('div', 'a-name', a.name));
    info.appendChild(el('div', 'a-desc', `${a.desc} → ${a.reward}`));
    div.appendChild(info);
    achGrid.appendChild(div);
  });
  document.getElementById('nightMarketCounter').textContent = `夜市小吃累計：${progress.nightMarketEaten} / 50`;

  renderPreview();
}

// Dex modal
let dexSelectedId = TAIWAN_SNAKES[0].id;
function renderDexModal() {
  const tabs = document.getElementById('dexTabs');
  clear(tabs);
  TAIWAN_SNAKES.forEach((s) => {
    const btn = el('button', `chip tw${dexSelectedId === s.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.appendChild(el('span', `swatch sw-${s.id}`));
    btn.appendChild(el('span', '', s.name));
    btn.addEventListener('click', () => {
      dexSelectedId = s.id;
      renderDexModal();
    });
    tabs.appendChild(btn);
  });

  const s = TAIWAN_SNAKES.find((x) => x.id === dexSelectedId) || TAIWAN_SNAKES[0];
  const played = progress.twSnakesPlayed.includes(s.id);
  const card = document.getElementById('dexFullCard');
  clear(card);

  const preview = el('div', 'dex-full-preview');
  const dc = document.createElement('canvas');
  dc.id = 'dexCanvas';
  dc.width = 220;
  dc.height = 84;
  preview.appendChild(dc);

  const meta = el('div');
  meta.appendChild(el('div', 'dex-title', `${s.name} ${played ? '✅ 已收集' : '（尚未遊玩）'}`));
  meta.appendChild(el('div', 'dex-latin-block', s.latin));
  meta.appendChild(el('span', 'dex-tag', s.badge));
  preview.appendChild(meta);
  card.appendChild(preview);

  const grid = el('div', 'dex-grid single-col');
  grid.appendChild(buildDexInfoRow('外觀特徵', s.appearance));
  grid.appendChild(buildDexInfoRow('棲息地', s.habitat));
  grid.appendChild(buildDexInfoRow('習性', s.habit));
  grid.appendChild(buildDexInfoRow('保育知識', s.conservation));
  card.appendChild(grid);

  const ctx = dc.getContext('2d');
  drawBackground(ctx, 220, 6, 'grass');
  for (let i = 4; i >= 1; i--) {
    drawBodySegment(ctx, 160 - i * 28, 42 + Math.sin(i) * 5, 16, i, 5, s.id, false);
  }
  drawCuteHead(ctx, 164, 42, 18, 'right', { headColor: s.headTint, tongueOut: true });
}

// Game engine
const gameScreen = document.getElementById('gameScreen');
const canvasStage = document.getElementById('canvasStage');
const canvasFrame = document.getElementById('canvasFrame');
const gameCanvas = document.getElementById('gameCanvas');
const gCtx = gameCanvas.getContext('2d');

let gameState = 'idle';
let gridCount = 16;
let cellSize = 24;
let snake = [];
let dir = 'right';
let nextDirQueue = [];
let food = null;
let specialItem = null;
let obstacles = [];
let floatingTexts = [];
let score = 0;
let foodEaten = 0;
let combo = 0;
let maxCombo = 1;
let comboExpiresAt = 0;
let feverUntil = 0;
let tickTimer = 0;
let lastFrameAt = 0;
let rafId = null;
let stepCounter = 0;
let sessionNewAchievements = [];
let sessionLastFoodLabel = '珍珠奶茶';
let sessionNightMarketCount = 0;
let feverTriggeredThisRun = false;

function resizeGameCanvas() {
  const rect = canvasStage.getBoundingClientRect();
  const maxSide = Math.max(240, Math.min(rect.width - 14, rect.height - 14, 480));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const side = Math.floor(maxSide);
  gameCanvas.style.width = `${side}px`;
  gameCanvas.style.height = `${side}px`;
  gameCanvas.width = Math.floor(side * dpr);
  gameCanvas.height = Math.floor(side * dpr);
  gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cellSize = side / gridCount;
}

function isOccupied(x, y) {
  return snake.some((s) => s.x === x && s.y === y)
    || obstacles.some((o) => o.x === x && o.y === y)
    || (food && food.x === x && food.y === y)
    || (specialItem && specialItem.x === x && specialItem.y === y);
}

function randomFreeCell() {
  for (let i = 0; i < 300; i++) {
    const x = Math.floor(Math.random() * gridCount);
    const y = Math.floor(Math.random() * gridCount);
    if (!isOccupied(x, y)) return { x, y };
  }
  return null;
}

function spawnObstacles(count) {
  obstacles = [];
  const startY = Math.floor(gridCount / 2);
  for (let i = 0; i < count; i++) {
    const pos = randomFreeCell();
    if (!pos) break;
    if (Math.abs(pos.y - startY) <= 1 && pos.x >= 1 && pos.x <= 8) continue;
    obstacles.push(pos);
  }
}

function pickFoodItem() {
  if (settings.foodTheme === 'mixed') {
    return ALL_MIXED_FOODS[Math.floor(Math.random() * ALL_MIXED_FOODS.length)];
  }
  const ft = FOOD_THEMES.find((t) => t.id === settings.foodTheme) || FOOD_THEMES[0];
  const chosen = ft.items[Math.floor(Math.random() * ft.items.length)];
  return { ...chosen, isNightMarket: ft.id === 'nightmarket' };
}

function spawnFood() {
  const pos = randomFreeCell();
  if (!pos) return;
  food = { ...pos, ...pickFoodItem() };
}

function maybeSpawnSpecial(now) {
  if (specialItem || Math.random() > 0.24) return;
  const pos = randomFreeCell();
  if (!pos) return;
  const isPotion = snake.length >= 9 && Math.random() < 0.42;
  specialItem = {
    type: isPotion ? 'potion' : 'gold',
    x: pos.x,
    y: pos.y,
    spawnAt: now,
    ttl: isPotion ? 9500 : 7000,
  };
}

function checkAndUnlockAchievement(id) {
  if (progress.achievements[id]) return;
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (!ach) return;
  progress.achievements[id] = true;
  sessionNewAchievements.push(ach);
  storage.scheduleSave();
  showToast(`🏆 解鎖成就：${ach.name}（獲得${ach.reward}）`);
}

function updateHUD(now = Date.now()) {
  document.getElementById('hudScore').textContent = String(score);
  document.getElementById('hudLength').textContent = String(snake.length);
  const isFever = now < feverUntil;
  const mult = Math.max(1, combo);
  document.getElementById('hudCombo').textContent = isFever ? `x${mult}🔥` : `x${mult}`;
  document.getElementById('hudComboPill').classList.toggle('fever', isFever);
  canvasFrame.classList.toggle('fever-glow', isFever);

  const bar = document.getElementById('comboBarFill');
  const txt = document.getElementById('comboBarText');
  const diff = getDifficultyInfo();
  if (isFever) {
    const left = Math.max(0, feverUntil - now);
    bar.style.width = `${(left / 8000) * 100}%`;
    bar.classList.add('fever');
    txt.textContent = `✨ 狂熱模式 Fever Time！得分雙倍 (${(left / 1000).toFixed(1)}s)`;
  } else if (combo > 0 && now < comboExpiresAt) {
    const left = Math.max(0, comboExpiresAt - now);
    bar.style.width = `${(left / diff.comboMs) * 100}%`;
    bar.classList.remove('fever');
    txt.textContent = `Combo x${combo}｜再連吃 ${Math.max(0, 5 - combo)} 次啟動狂熱模式！`;
  } else {
    bar.style.width = '0%';
    bar.classList.remove('fever');
    txt.textContent = '連續進食累積 Combo x5 啟動狂熱模式！';
  }
  document.getElementById('hudSoundBtn').textContent = settings.sound ? '🔊' : '🔇';
  updateSpeedButton();
}

function addFloatingText(gridX, gridY, text, color = '#ff6b35') {
  floatingTexts.push({ x: (gridX + 0.5) * cellSize, y: (gridY + 0.35) * cellSize, text, color, life: 1.0 });
}

function stepGame(now) {
  if (combo > 0 && now >= comboExpiresAt && now >= feverUntil) combo = 0;
  if (specialItem && now - specialItem.spawnAt >= specialItem.ttl) specialItem = null;

  const opposite = { up: 'down', down: 'up', left: 'right', right: 'left' };
  while (nextDirQueue.length > 0) {
    const candidate = nextDirQueue.shift();
    if (candidate !== opposite[dir] && candidate !== dir) {
      dir = candidate;
      break;
    }
  }

  const head = snake[0];
  const vec = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }[dir];
  const nx = head.x + vec.x;
  const ny = head.y + vec.y;

  const hitWall = nx < 0 || nx >= gridCount || ny < 0 || ny >= gridCount;
  const hitObs = obstacles.some((o) => o.x === nx && o.y === ny);
  const hitSelf = snake.some((seg, idx) => idx < snake.length - 1 && seg.x === nx && seg.y === ny);
  if (hitWall || hitObs || hitSelf) {
    gameOver();
    return;
  }

  snake.unshift({ x: nx, y: ny });
  stepCounter++;

  let ate = false;
  if (food && nx === food.x && ny === food.y) {
    ate = true;
    foodEaten++;
    combo = now < comboExpiresAt || now < feverUntil ? Math.min(combo + 1, 9) : 1;
    maxCombo = Math.max(maxCombo, combo);
    comboExpiresAt = now + getDifficultyInfo().comboMs;

    let feverBonus = 1;
    if (combo >= 5 && !feverTriggeredThisRun) {
      feverTriggeredThisRun = true;
      checkAndUnlockAchievement('fever');
    }
    if (combo >= 5 && now >= feverUntil) {
      feverUntil = now + 8000;
      SFX.fever();
      triggerHaptic(60, true);
      addFloatingText(nx, ny - 0.5, '🔥 FEVER!', '#f59f00');
    }
    if (now < feverUntil) feverBonus = 2;

    const gain = Math.round(food.score * (1 + (combo - 1) * 0.2) * feverBonus);
    score += gain;
    sessionLastFoodLabel = food.label;

    if (food.isNightMarket) {
      sessionNightMarketCount++;
      progress.nightMarketEaten++;
      storage.scheduleSave();
      if (progress.nightMarketEaten >= 50) checkAndUnlockAchievement('night50');
    }
    if (score >= 100) checkAndUnlockAchievement('score100');
    if (score >= 500) checkAndUnlockAchievement('score500');

    addFloatingText(nx, ny, `+${gain}`, feverBonus > 1 ? '#e67700' : '#d9480f');
    SFX.eat();
    triggerHaptic(22, false);
    spawnFood();
    maybeSpawnSpecial(now);
  } else if (specialItem && nx === specialItem.x && ny === specialItem.y) {
    ate = true;
    if (specialItem.type === 'gold') {
      const gain = 80 * (now < feverUntil ? 2 : 1);
      score += gain;
      if (score >= 100) checkAndUnlockAchievement('score100');
      if (score >= 500) checkAndUnlockAchievement('score500');
      addFloatingText(nx, ny, `+${gain} ✨`, '#d99000');
      SFX.gold();
      triggerHaptic(45, true);
    } else {
      const removeCount = Math.min(3, Math.max(0, snake.length - 4));
      for (let i = 0; i < removeCount; i++) snake.pop();
      score += 20;
      addFloatingText(nx, ny, '縮短! +20', '#2b9d74');
      SFX.potion();
      triggerHaptic(30, false);
    }
    specialItem = null;
  }

  if (!ate) snake.pop();
  updateHUD(now);
}

function renderGame(now) {
  const side = cellSize * gridCount;
  drawBackground(gCtx, side, gridCount, settings.bgTheme);

  obstacles.forEach((o) => {
    const ox = o.x * cellSize;
    const oy = o.y * cellSize;
    gCtx.fillStyle = '#8b776b';
    drawRoundedRect(gCtx, ox + 2, oy + 2, cellSize - 4, cellSize - 4, Math.max(4, cellSize * 0.22));
    gCtx.fill();
    gCtx.fillStyle = '#b09b8e';
    drawRoundedRect(gCtx, ox + 4, oy + 4, cellSize - 8, (cellSize - 8) * 0.55, Math.max(3, cellSize * 0.16));
    gCtx.fill();
  });

  if (food) {
    const fx = (food.x + 0.5) * cellSize;
    const fy = (food.y + 0.5) * cellSize;
    const bob = Math.sin(now * 0.006) * 2;
    gCtx.fillStyle = 'rgba(255,255,255,0.65)';
    gCtx.beginPath(); gCtx.arc(fx, fy + 1, cellSize * 0.44, 0, Math.PI * 2); gCtx.fill();
    gCtx.font = `${Math.floor(cellSize * 0.78)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'middle';
    gCtx.fillText(food.emoji, fx, fy + bob + 1);
  }

  if (specialItem) {
    const sx = (specialItem.x + 0.5) * cellSize;
    const sy = (specialItem.y + 0.5) * cellSize;
    const remain = Math.max(0, 1 - (now - specialItem.spawnAt) / specialItem.ttl);
    gCtx.strokeStyle = specialItem.type === 'gold' ? '#ffb703' : '#3fb68b';
    gCtx.lineWidth = Math.max(2.5, cellSize * 0.12);
    gCtx.beginPath();
    gCtx.arc(sx, sy, cellSize * 0.47, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain);
    gCtx.stroke();
    gCtx.font = `${Math.floor(cellSize * 0.72)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'middle';
    gCtx.fillText(specialItem.type === 'gold' ? '🍎' : '🧪', sx, sy + 1);
  }

  const isFever = now < feverUntil;
  for (let i = snake.length - 1; i >= 1; i--) {
    const seg = snake[i];
    const r = cellSize * (0.45 - Math.min(i, 10) * 0.006);
    drawBodySegment(gCtx, (seg.x + 0.5) * cellSize, (seg.y + 0.5) * cellSize, Math.max(cellSize * 0.32, r), i, snake.length, settings.pattern, isFever);
  }

  if (snake.length > 0) {
    const head = snake[0];
    drawCuteHead(gCtx, (head.x + 0.5) * cellSize, (head.y + 0.5) * cellSize, cellSize * 0.48, dir, {
      headColor: getHeadColorHex(),
      accessory: settings.accessory,
      isDead: gameState === 'gameover',
      tongueOut: gameState === 'playing' && stepCounter % 6 < 2,
      fever: isFever,
    });
  }

  if (gameState === 'ready') {
    const side = cellSize * gridCount;
    gCtx.save();
    gCtx.fillStyle = 'rgba(61, 44, 36, 0.34)';
    gCtx.fillRect(0, 0, side, side);
    gCtx.fillStyle = '#fff';
    gCtx.font = `900 ${Math.max(16, Math.floor(side * 0.068))}px sans-serif`;
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'middle';
    gCtx.fillText('準備好就按中間 ▶ 開始！', side / 2, side / 2);
    gCtx.restore();
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y -= 0.7;
    ft.life -= 0.025;
    if (ft.life <= 0) {
      floatingTexts.splice(i, 1);
      continue;
    }
    gCtx.save();
    gCtx.globalAlpha = Math.max(0, ft.life);
    gCtx.font = `900 ${Math.max(13, Math.floor(cellSize * 0.62))}px sans-serif`;
    gCtx.textAlign = 'center';
    gCtx.strokeStyle = '#fff';
    gCtx.lineWidth = 4;
    gCtx.strokeText(ft.text, ft.x, ft.y);
    gCtx.fillStyle = ft.color;
    gCtx.fillText(ft.text, ft.x, ft.y);
    gCtx.restore();
  }
}

function gameLoop(ts) {
  const now = Date.now();
  if (!lastFrameAt) lastFrameAt = ts;
  const dt = ts - lastFrameAt;
  lastFrameAt = ts;

  if (gameState === 'playing') {
    tickTimer += dt;
    const speedMs = getSpeedInfo().ms;
    if (tickTimer >= speedMs) {
      tickTimer -= speedMs;
      stepGame(now);
    }
    if (gameState === 'playing') updateHUD(now);
  }

  renderGame(now);
  if (gameState !== 'idle') rafId = requestAnimationFrame(gameLoop);
}

function updateSpeedButton() {
  const btn = document.getElementById('hudSpeedBtn');
  if (!btn) return;
  if (settings.speed === 'fast') {
    btn.textContent = '⚡ 快';
    btn.classList.add('is-fast');
  } else if (settings.speed === 'medium') {
    btn.textContent = '🐇 中';
    btn.classList.remove('is-fast');
  } else {
    btn.textContent = '🐢 慢';
    btn.classList.remove('is-fast');
  }
}

function updateCenterButton() {
  const btn = document.getElementById('dpadCenterBtn');
  const hint = document.getElementById('controlHint');
  btn.classList.remove('start-ready', 'is-paused');
  if (gameState === 'ready') {
    btn.textContent = '▶';
    btn.setAttribute('aria-label', '開始遊戲');
    btn.classList.add('start-ready');
    hint.textContent = '按十字中間 ▶ 開始遊戲！';
  } else if (gameState === 'playing') {
    btn.textContent = '⏸';
    btn.setAttribute('aria-label', '暫停遊戲');
    hint.textContent = '按中間 ⏸ 暫停 ｜ 手機：滑動或按鍵 ｜ 電腦：方向鍵 / WASD';
  } else if (gameState === 'paused') {
    btn.textContent = '▶';
    btn.setAttribute('aria-label', '繼續遊戲');
    btn.classList.add('is-paused');
    hint.textContent = '已暫停，按中間 ▶ 繼續遊戲';
  } else {
    btn.textContent = '⏸';
    btn.setAttribute('aria-label', '遊戲結束');
  }
}

function handleCenterAction() {
  if (gameState === 'ready') {
    gameState = 'playing';
    lastFrameAt = 0;
    SFX.click();
    triggerHaptic(22, false);
    updateCenterButton();
  } else if (gameState === 'playing' || gameState === 'paused') {
    togglePause();
  }
}

function startGame() {
  const diff = getDifficultyInfo();
  gridCount = diff.grid;
  const startY = Math.floor(gridCount / 2);
  snake = [{ x: 5, y: startY }, { x: 4, y: startY }, { x: 3, y: startY }, { x: 2, y: startY }];
  dir = 'right';
  nextDirQueue = [];
  specialItem = null;
  floatingTexts = [];
  score = 0;
  foodEaten = 0;
  combo = 0;
  maxCombo = 1;
  comboExpiresAt = 0;
  feverUntil = 0;
  tickTimer = 0;
  lastFrameAt = 0;
  stepCounter = 0;
  sessionNewAchievements = [];
  sessionNightMarketCount = 0;
  feverTriggeredThisRun = false;

  if (TAIWAN_SNAKES.some((s) => s.id === settings.pattern)) {
    if (!progress.twSnakesPlayed.includes(settings.pattern)) {
      progress.twSnakesPlayed.push(settings.pattern);
      storage.scheduleSave();
    }
    if (progress.twSnakesPlayed.length >= 5) checkAndUnlockAchievement('all5snakes');
  }

  obstacles = [];
  if (settings.obstacles) spawnObstacles(diff.obsCount);
  spawnFood();

  document.getElementById('setupScreen').classList.add('hidden');
  gameScreen.classList.add('active');
  gameScreen.setAttribute('aria-hidden', 'false');
  document.body.classList.add('playing-lock');
  document.getElementById('pauseOverlay').classList.remove('show');
  document.getElementById('resultModal').classList.remove('show');

  gameState = 'ready';
  resizeGameCanvas();
  updateHUD();
  updateCenterButton();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(gameLoop);
}

function buildRunTitle() {
  const pat = getPatternInfo();
  const snack = sessionNightMarketCount > 0 ? sessionLastFoodLabel : '探險家';
  if (score >= 500) return `傳奇${snack}${pat.name}`;
  if (score >= 250) return `夜市霸主${pat.name}`;
  return `夜市${snack}${pat.name}`;
}

function gameOver() {
  gameState = 'gameover';
  SFX.crash();
  triggerHaptic(140, true);
  updateHUD();
  updateCenterButton();

  const runTitle = buildRunTitle();
  const entry = {
    id: Date.now(),
    score,
    snake: getPatternInfo().name,
    diff: getDifficultyInfo().name,
    date: new Date().toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }),
  };
  leaderboard.push(entry);
  leaderboard.sort((a, b) => b.score - a.score);
  leaderboard = leaderboard.slice(0, 5);
  store.leaderboard = leaderboard;
  storage.scheduleSave(true);

  setTimeout(() => {
    if (gameState !== 'gameover') return;
    showResultModal(runTitle, entry.id);
  }, 650);
}

let lastShareText = '';
function showResultModal(runTitle, currentId) {
  document.getElementById('resTitle').textContent = runTitle;
  document.getElementById('resScore').textContent = String(score);
  document.getElementById('resMaxCombo').textContent = `x${maxCombo}`;
  document.getElementById('resFoodCount').textContent = String(foodEaten);

  const newBox = document.getElementById('resNewAchBox');
  const newList = document.getElementById('resNewAchList');
  clear(newList);
  if (sessionNewAchievements.length > 0) {
    newBox.classList.add('show');
    sessionNewAchievements.forEach((a) => {
      const row = el('div');
      row.appendChild(document.createTextNode(`${a.icon} `));
      row.appendChild(el('b', '', a.name));
      row.appendChild(document.createTextNode(` — 解鎖「${a.reward}」`));
      newList.appendChild(row);
    });
  } else {
    newBox.classList.remove('show');
  }

  const lbEl = document.getElementById('leaderboardList');
  clear(lbEl);
  leaderboard.forEach((row, idx) => {
    const div = el('div', `lb-row${row.id === currentId ? ' me' : ''}`);
    div.appendChild(el('span', 'lb-rank', idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : String(idx + 1)));
    div.appendChild(el('span', 'lb-mid', `${row.snake}（${row.diff}）· ${row.date}`));
    div.appendChild(el('span', 'lb-score', `${row.score} 分`));
    lbEl.appendChild(div);
  });

  lastShareText = `🐍 我在《台灣萌寵貪食蛇》獲得了「${runTitle}」稱號！\n🏆 總分：${score} 分｜最高連擊：x${maxCombo}｜吃掉 ${foodEaten} 份食物\n快來挑戰我的台灣夜市生態紀錄吧！`;
  document.getElementById('resultModal').classList.add('show');
}

function exitToSetup() {
  gameState = 'idle';
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  document.getElementById('resultModal').classList.remove('show');
  document.getElementById('pauseOverlay').classList.remove('show');
  gameScreen.classList.remove('active');
  gameScreen.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('playing-lock');
  document.getElementById('setupScreen').classList.remove('hidden');
  renderSetupUI();
}

function togglePause() {
  if (gameState === 'ready') {
    handleCenterAction();
    return;
  }
  if (gameState === 'playing') {
    gameState = 'paused';
    document.getElementById('pauseOverlay').classList.add('show');
  } else if (gameState === 'paused') {
    gameState = 'playing';
    lastFrameAt = 0;
    document.getElementById('pauseOverlay').classList.remove('show');
  }
  updateCenterButton();
}

function queueDirection(d) {
  if (gameState !== 'playing') return;
  const last = nextDirQueue.length > 0 ? nextDirQueue[nextDirQueue.length - 1] : dir;
  if (last === d || nextDirQueue.length >= 3) return;
  nextDirQueue.push(d);
}

// Inputs
window.addEventListener('keydown', (e) => {
  if (gameState !== 'ready' && gameState !== 'playing' && gameState !== 'paused') return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === ' ' || k === 'p' || (gameState === 'ready' && k === 'enter')) {
    handleCenterAction();
    return;
  }
  if (gameState !== 'playing') return;
  if (k === 'arrowup' || k === 'w') queueDirection('up');
  else if (k === 'arrowdown' || k === 's') queueDirection('down');
  else if (k === 'arrowleft' || k === 'a') queueDirection('left');
  else if (k === 'arrowright' || k === 'd') queueDirection('right');
});

let touchStartX = 0;
let touchStartY = 0;
let touchActive = false;
gameScreen.addEventListener('touchstart', (e) => {
  if (e.target.closest('button')) return;
  const t = e.touches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
  touchActive = true;
}, { passive: true });

gameScreen.addEventListener('touchmove', (e) => {
  if (!touchActive) return;
  e.preventDefault();
  const t = e.touches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  if (Math.hypot(dx, dy) < 22) return;
  queueDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}, { passive: false });

gameScreen.addEventListener('touchend', () => { touchActive = false; });

document.querySelectorAll('#dpad button[data-dir]').forEach((btn) => {
  const d = btn.dataset.dir;
  const handler = (e) => {
    e.preventDefault();
    queueDirection(d);
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 100);
  };
  btn.addEventListener('touchstart', handler, { passive: false });
  btn.addEventListener('mousedown', handler);
});

document.getElementById('dpadCenterBtn').addEventListener('click', (e) => {
  e.preventDefault();
  handleCenterAction();
});

// UI bindings
document.getElementById('savePresetBtn').addEventListener('click', () => {
  const input = document.getElementById('presetNameInput');
  const name = input.value.trim().slice(0, 16);
  if (!name) {
    showToast('請先輸入範例名稱喔！');
    input.focus();
    return;
  }
  savedPresets.push({ name, settings: { ...settings } });
  storage.scheduleSave();
  input.value = '';
  renderSetupUI();
  showToast(`已儲存範例「${name}」`);
});

document.getElementById('toggleObstacles').addEventListener('change', (e) => {
  settings.obstacles = e.target.checked;
  storage.scheduleSave();
  renderPreview();
});
document.getElementById('toggleSound').addEventListener('change', (e) => {
  settings.sound = e.target.checked;
  storage.scheduleSave();
  if (settings.sound) SFX.click();
});
document.getElementById('toggleVibrate').addEventListener('change', (e) => {
  settings.vibrate = e.target.checked;
  storage.scheduleSave();
  if (settings.vibrate) triggerHaptic(20);
});

document.getElementById('startGameBtn').addEventListener('click', () => { SFX.click(); startGame(); });
document.getElementById('hudSoundBtn').addEventListener('click', () => {
  settings.sound = !settings.sound;
  storage.scheduleSave();
  updateHUD();
  if (settings.sound) SFX.click();
});
document.getElementById('hudSpeedBtn').addEventListener('click', () => {
  settings.speed = settings.speed === 'fast' ? 'slow' : 'fast';
  storage.scheduleSave();
  updateSpeedButton();
  SFX.click();
  showToast(settings.speed === 'fast' ? '⚡ 已切換為快速模式' : '🐢 已切換為慢速模式');
});
document.getElementById('resumeBtn').addEventListener('click', togglePause);
document.getElementById('hudBackBtn').addEventListener('click', exitToSetup);
document.getElementById('pauseBackBtn').addEventListener('click', exitToSetup);

document.getElementById('openDexBtn').addEventListener('click', () => {
  dexSelectedId = TAIWAN_SNAKES.some((s) => s.id === settings.pattern) ? settings.pattern : TAIWAN_SNAKES[0].id;
  renderDexModal();
  document.getElementById('dexModal').classList.add('show');
});
document.getElementById('closeDexBtn').addEventListener('click', () => document.getElementById('dexModal').classList.remove('show'));
document.getElementById('closeDexBtn2').addEventListener('click', () => document.getElementById('dexModal').classList.remove('show'));
document.getElementById('equipDexSnakeBtn').addEventListener('click', () => {
  const s = TAIWAN_SNAKES.find((x) => x.id === dexSelectedId);
  if (s) {
    settings.pattern = s.id;
    settings.headColor = s.headId;
    storage.scheduleSave();
    renderSetupUI();
    showToast(`已套用「${s.name}」花紋`);
  }
  document.getElementById('dexModal').classList.remove('show');
});

document.getElementById('closeResultBtn').addEventListener('click', exitToSetup);
document.getElementById('playAgainBtn').addEventListener('click', startGame);
document.getElementById('backToSetupBtn').addEventListener('click', exitToSetup);
document.getElementById('copyShareBtn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lastShareText);
    showToast('📋 已複製戰績分享文，快去貼給朋友挑戰！');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = lastShareText;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('📋 已複製戰績分享文！');
  }
});

window.addEventListener('resize', () => {
  if (gameState !== 'idle') resizeGameCanvas();
});

// Detect LINE in-app browser and offer official openExternalBrowser=1 jump
(function initLineNotice() {
  const isLine = /Line\//i.test(navigator.userAgent || '');
  const params = new URLSearchParams(window.location.search);
  if (!isLine || params.get('openExternalBrowser') === '1') return;
  const banner = document.getElementById('lineBanner');
  const btn = document.getElementById('openExternalBtn');
  if (!banner || !btn) return;
  banner.classList.remove('hidden');
  btn.addEventListener('click', () => {
    const url = new URL(window.location.href);
    url.searchParams.set('openExternalBrowser', '1');
    window.location.href = url.toString();
  });
})();

renderSetupUI();
