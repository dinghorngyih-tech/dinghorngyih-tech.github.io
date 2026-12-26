import { storage, createEmptySaveData, GRID_SIZE } from './storage.js';

/**
 * 2048 遊戲核心邏輯與畫面互動 (app.js)
 * ------------------------------------------------------------
 * - 零 innerHTML / outerHTML / document.write / eval。
 * - 使用 Web Audio API 即時合成音效（無外部音檔依賴）。
 * - 支援淺色／深色主題、鍵盤方向鍵、WASD、觸控滑動與方向按鈕。
 */

function byId(id) {
  return document.getElementById(id);
}

function clearEl(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function showBanner(text, kind) {
  const banner = byId('status-banner');
  if (!text) {
    banner.className = 'status-banner hidden';
    banner.textContent = '';
    return;
  }
  banner.textContent = text;
  banner.className = 'status-banner' + (kind ? ' ' + kind : '');
}

/* ==================== Web Audio 音效合成 ==================== */

const soundFx = (() => {
  let ctx = null;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, durationSec, type, gainPeak) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  return {
    move(enabled) {
      if (!enabled) return;
      playTone(210, 0.06, 'triangle', 0.06);
    },
    merge(enabled, maxMerged) {
      if (!enabled) return;
      const base = Math.min(820, 300 + Math.log2(Math.max(4, maxMerged)) * 45);
      playTone(base, 0.12, 'sine', 0.09);
    },
    win(enabled) {
      if (!enabled) return;
      playTone(523, 0.16, 'sine', 0.1);
      window.setTimeout(() => playTone(659, 0.16, 'sine', 0.1), 110);
      window.setTimeout(() => playTone(784, 0.28, 'sine', 0.11), 220);
    },
    over(enabled) {
      if (!enabled) return;
      playTone(260, 0.18, 'sawtooth', 0.05);
      window.setTimeout(() => playTone(190, 0.28, 'sawtooth', 0.05), 160);
    }
  };
})();

/* ==================== 遊戲狀態 ==================== */

let state = storage.load() || createEmptySaveData();
let touchStartX = 0;
let touchStartY = 0;
let popCoords = new Set();

function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  byId('btn-theme').textContent = t === 'dark' ? '淺色' : '深色';
  state.settings.theme = t;
}

function applySound(enabled) {
  const on = Boolean(enabled);
  const btn = byId('btn-sound');
  btn.textContent = on ? '音效：開' : '音效：關';
  btn.setAttribute('aria-pressed', String(on));
  state.settings.soundEnabled = on;
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

function hasAnyTile(board) {
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (board[r][c] !== 0) return true;
    }
  }
  return false;
}

function addRandomTile() {
  const empties = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (state.board[r][c] === 0) empties.push([r, c]);
    }
  }
  if (!empties.length) return null;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  state.board[r][c] = Math.random() < 0.9 ? 2 : 4;
  return r + ',' + c;
}

function canMove() {
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const v = state.board[r][c];
      if (v === 0) return true;
      if (c + 1 < GRID_SIZE && state.board[r][c + 1] === v) return true;
      if (r + 1 < GRID_SIZE && state.board[r + 1][c] === v) return true;
    }
  }
  return false;
}

function slideLine(line) {
  const nums = line.filter((n) => n !== 0);
  const out = [];
  const mergedIdx = [];
  let gained = 0;
  let maxMerged = 0;

  for (let i = 0; i < nums.length; i += 1) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const val = nums[i] * 2;
      mergedIdx.push(out.length);
      out.push(val);
      gained += val;
      if (val > maxMerged) maxMerged = val;
      i += 1;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < GRID_SIZE) out.push(0);
  return { line: out, gained, maxMerged, mergedIdx };
}

function showOverlay(title, showKeepPlaying) {
  byId('overlay-title').textContent = title;
  byId('btn-keep-playing').classList.toggle('hidden', !showKeepPlaying);
  byId('board-overlay').classList.remove('hidden');
}

function hideOverlay() {
  byId('board-overlay').classList.add('hidden');
}

function render() {
  const boardEl = byId('board');
  clearEl(boardEl);

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const val = state.board[r][c];
      const cls = ['tile', val === 0 ? 'v0' : val <= 2048 ? 'v' + val : 'vsuper'];
      if (popCoords.has(r + ',' + c)) cls.push('pop');
      const tile = createEl('div', cls.join(' '), val === 0 ? '' : String(val));
      tile.setAttribute('role', 'gridcell');
      boardEl.appendChild(tile);
    }
  }

  byId('score').textContent = String(state.score);
  byId('best-score').textContent = String(state.bestScore);
  byId('btn-undo').disabled = state.history === null;
}

function move(dir) {
  const prevBoard = cloneBoard(state.board);
  const prevScore = state.score;
  const next = createEmptySaveData().board;
  const newPops = new Set();
  let totalGain = 0;
  let maxMerged = 0;
  let changed = false;

  for (let i = 0; i < GRID_SIZE; i += 1) {
    const line = [];
    for (let j = 0; j < GRID_SIZE; j += 1) {
      if (dir === 'left') line.push(state.board[i][j]);
      else if (dir === 'right') line.push(state.board[i][GRID_SIZE - 1 - j]);
      else if (dir === 'up') line.push(state.board[j][i]);
      else if (dir === 'down') line.push(state.board[GRID_SIZE - 1 - j][i]);
    }

    const res = slideLine(line);
    totalGain += res.gained;
    if (res.maxMerged > maxMerged) maxMerged = res.maxMerged;

    for (let j = 0; j < GRID_SIZE; j += 1) {
      let r = i;
      let c = j;
      if (dir === 'right') { r = i; c = GRID_SIZE - 1 - j; }
      else if (dir === 'up') { r = j; c = i; }
      else if (dir === 'down') { r = GRID_SIZE - 1 - j; c = i; }

      next[r][c] = res.line[j];
      if (next[r][c] !== state.board[r][c]) changed = true;
      if (res.mergedIdx.includes(j)) newPops.add(r + ',' + c);
    }
  }

  if (!changed) return;

  state.history = { board: prevBoard, score: prevScore };
  state.board = next;
  state.score += totalGain;
  if (state.score > state.bestScore) state.bestScore = state.score;

  const addedKey = addRandomTile();
  if (addedKey) newPops.add(addedKey);
  popCoords = newPops;

  if (maxMerged > 0) soundFx.merge(state.settings.soundEnabled, maxMerged);
  else soundFx.move(state.settings.soundEnabled);

  if (!state.hasWon && state.board.some((row) => row.includes(2048))) {
    state.hasWon = true;
    soundFx.win(state.settings.soundEnabled);
    showOverlay('恭喜達成 2048！', true);
    showBanner('恭喜達成 2048！可以繼續挑戰更高分。', 'success');
  } else if (!canMove()) {
    soundFx.over(state.settings.soundEnabled);
    showOverlay('遊戲結束！本局分數：' + state.score, false);
    showBanner('沒有可合併的方塊了，按「新局」再挑戰一次！', '');
  }

  storage.scheduleSave(state);
  render();
}

function undo() {
  if (!state.history) return;
  state.board = cloneBoard(state.history.board);
  state.score = state.history.score;
  state.history = null;
  popCoords = new Set();
  hideOverlay();
  showBanner('', '');
  storage.scheduleSave(state);
  render();
}

function newGame() {
  const best = state.bestScore;
  const settings = { ...state.settings };
  state = createEmptySaveData();
  state.bestScore = best;
  state.settings = settings;
  popCoords = new Set();
  const k1 = addRandomTile();
  const k2 = addRandomTile();
  if (k1) popCoords.add(k1);
  if (k2) popCoords.add(k2);
  hideOverlay();
  showBanner('', '');
  storage.scheduleSave(state);
  render();
}

function renderSaveMeta() {
  const meta = storage.getMeta();
  const box = byId('save-meta');
  clearEl(box);
  box.appendChild(createEl('div', '', '結構版本 (schemaVersion)：' + meta.schemaVersion));
  box.appendChild(createEl('div', '', '存檔修訂次 (revision)：' + meta.revision));
  box.appendChild(createEl('div', '', '最後更新 (updatedAt)：' + meta.updatedAt));
  box.appendChild(createEl('div', '', '儲存方式：' + meta.storageMode));
}

/* ==================== 啟動與事件綁定 ==================== */

applyTheme(state.settings.theme);
applySound(state.settings.soundEnabled);
if (storage.lastNotice) showBanner(storage.lastNotice, 'error');

if (!hasAnyTile(state.board)) {
  newGame();
} else {
  render();
  if (!canMove()) showOverlay('遊戲結束！本局分數：' + state.score, false);
}

byId('btn-new').addEventListener('click', newGame);
byId('btn-overlay-new').addEventListener('click', newGame);
byId('btn-undo').addEventListener('click', undo);

byId('btn-keep-playing').addEventListener('click', () => {
  state.keepPlaying = true;
  hideOverlay();
  storage.scheduleSave(state);
});

byId('btn-sound').addEventListener('click', () => {
  applySound(!state.settings.soundEnabled);
  storage.scheduleSave(state);
});

byId('btn-theme').addEventListener('click', () => {
  applyTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
  storage.scheduleSave(state);
});

document.querySelectorAll('.dpad button').forEach((btn) => {
  btn.addEventListener('click', () => move(btn.dataset.dir));
});

const wrap = byId('board-wrap');
wrap.addEventListener('touchstart', (e) => {
  if (!e.touches.length) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });
wrap.addEventListener('touchend', (e) => {
  if (!e.changedTouches.length) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
  if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
  else move(dy > 0 ? 'down' : 'up');
}, { passive: true });

document.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const map = {
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right'
  };
  const dir = map[e.key];
  if (!dir) return;
  e.preventDefault();
  move(dir);
});

const saveDialog = byId('save-dialog');
byId('btn-save-menu').addEventListener('click', () => {
  storage.flush();
  renderSaveMeta();
  if (typeof saveDialog.showModal === 'function') saveDialog.showModal();
});
byId('btn-save-close').addEventListener('click', () => {
  if (saveDialog.open) saveDialog.close();
});

byId('btn-export-save').addEventListener('click', () => {
  const blob = new Blob([storage.exportJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '2048-save.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showBanner('已匯出 JSON 存檔。', 'success');
});

byId('input-import-save').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    const res = storage.importJson(String(reader.result || ''));
    if (res.ok) {
      showBanner(res.message, 'success');
      window.location.reload();
    } else {
      showBanner(res.message, 'error');
    }
  });
  reader.readAsText(file);
  e.target.value = '';
});

byId('btn-reset-save').addEventListener('click', () => {
  storage.clear();
  showBanner('已重置本機存檔。', '');
  window.location.reload();
});
