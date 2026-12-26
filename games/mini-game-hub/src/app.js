import { storage } from './storage.js';
import { createChessPieceSvg } from './chessPieces.js';

/**
 * 西洋棋（3D 立體棋盤）— 核心邏輯與畫面互動 (app.js)
 * ------------------------------------------------------------
 * - 零 innerHTML / outerHTML / document.write / eval。
 * - AI 搜尋交由 ./src/worker.js 背景執行緒運算。
 * - 戰績與偏好透過 ./src/storage.js 以防抖 (debounce) 儲存。
 */

const GLYPHS = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
};

const INIT_BOARD = [
  'r','n','b','q','k','b','n','r',
  'p','p','p','p','p','p','p','p',
  null,null,null,null,null,null,null,null,
  null,null,null,null,null,null,null,null,
  null,null,null,null,null,null,null,null,
  null,null,null,null,null,null,null,null,
  'P','P','P','P','P','P','P','P',
  'R','N','B','Q','K','B','N','R'
];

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

/* ==================== Web Worker ==================== */

const workerBridge = (() => {
  let worker = null;
  let seq = 0;
  const pending = new Map();

  function ensureWorker() {
    if (worker) return worker;
    try {
      worker = new Worker('./src/worker.js');
      worker.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        entry.resolve(msg.payload);
      });
      worker.addEventListener('error', () => {
        showBanner('AI 背景運算 Worker 載入失敗，請確認以 HTTP 伺服器開啟本網頁。', 'error');
        pending.forEach((entry) => entry.reject(new Error('worker-error')));
        pending.clear();
      });
    } catch (_err) {
      showBanner('目前環境無法啟動 Web Worker，請透過 localhost 或網站部署環境開啟。', 'error');
      return null;
    }
    return worker;
  }

  function request(type, payload) {
    const w = ensureWorker();
    if (!w) return Promise.reject(new Error('worker-unavailable'));
    seq += 1;
    const id = seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      w.postMessage({ id, type, payload });
    });
  }

  return { request };
})();

/* ==================== 存檔與主題 ==================== */

storage.onNotice = (msg, kind) => showBanner(msg, kind);
storage.init();
const state = storage.getData();

function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  byId('btn-theme').textContent = t === 'dark' ? '淺色' : '深色';
  state.theme = t;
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

/* ==================== 西洋棋邏輯 ==================== */

let game = null;
let history = [];
let moveLabels = [];
let capturedByW = [];
let capturedByB = [];
let selectedSq = -1;
let legalTargets = [];
let lastMove = null;
let flipped = false;
let thinking = false;
let gameOver = false;

function cloneState(st) {
  return {
    board: st.board.slice(),
    turn: st.turn,
    castling: {
      wK: st.castling.wK,
      wQ: st.castling.wQ,
      bK: st.castling.bK,
      bQ: st.castling.bQ
    },
    enPassant: st.enPassant
  };
}

function isWhite(p) {
  return Boolean(p && p === p.toUpperCase());
}

function pieceColor(p) {
  if (!p) return null;
  return isWhite(p) ? 'w' : 'b';
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function findKing(board, color) {
  return board.indexOf(color === 'w' ? 'K' : 'k');
}

function isAttacked(board, sq, byColor) {
  const r = Math.floor(sq / 8);
  const c = sq % 8;

  const pawnDir = byColor === 'w' ? 1 : -1;
  const pawnChar = byColor === 'w' ? 'P' : 'p';
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (inBounds(pr, pc) && board[pr * 8 + pc] === pawnChar) return true;
  }

  const nChar = byColor === 'w' ? 'N' : 'n';
  for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc) && board[nr * 8 + nc] === nChar) return true;
  }

  const kChar = byColor === 'w' ? 'K' : 'k';
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr * 8 + nc] === kChar) return true;
    }
  }

  const rChar = byColor === 'w' ? 'R' : 'r';
  const qChar = byColor === 'w' ? 'Q' : 'q';
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p === rChar || p === qChar) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  const bChar = byColor === 'w' ? 'B' : 'b';
  for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p === bChar || p === qChar) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

function applyMove(st, move) {
  const next = cloneState(st);
  const { from, to, promo, castle, epCapture } = move;
  const p = next.board[from];
  const color = pieceColor(p);

  next.board[from] = null;
  if (epCapture !== null && epCapture !== undefined) next.board[epCapture] = null;
  next.board[to] = promo ? (color === 'w' ? promo.toUpperCase() : promo.toLowerCase()) : p;

  if (castle === 'K') {
    const row = color === 'w' ? 7 : 0;
    next.board[row * 8 + 5] = next.board[row * 8 + 7];
    next.board[row * 8 + 7] = null;
  } else if (castle === 'Q') {
    const row = color === 'w' ? 7 : 0;
    next.board[row * 8 + 3] = next.board[row * 8 + 0];
    next.board[row * 8 + 0] = null;
  }

  if (p === 'K') { next.castling.wK = false; next.castling.wQ = false; }
  if (p === 'k') { next.castling.bK = false; next.castling.bQ = false; }
  if (from === 56 || to === 56) next.castling.wQ = false;
  if (from === 63 || to === 63) next.castling.wK = false;
  if (from === 0 || to === 0) next.castling.bQ = false;
  if (from === 7 || to === 7) next.castling.bK = false;

  next.enPassant = null;
  if (p.toLowerCase() === 'p' && Math.abs(Math.floor(to / 8) - Math.floor(from / 8)) === 2) {
    next.enPassant = (from + to) / 2;
  }
  next.turn = color === 'w' ? 'b' : 'w';
  return next;
}

function legalMovesFor(st, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  const pseudo = [];
  const b = st.board;

  for (let i = 0; i < 64; i += 1) {
    const p = b[i];
    if (!p || pieceColor(p) !== color) continue;
    const type = p.toLowerCase();
    const r = Math.floor(i / 8);
    const c = i % 8;

    if (type === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;
      const f1 = (r + dir) * 8 + c;
      if (inBounds(r + dir, c) && !b[f1]) {
        if (r + dir === promoRow) pseudo.push({ from: i, to: f1, promo: 'q' });
        else {
          pseudo.push({ from: i, to: f1 });
          const f2 = (r + dir * 2) * 8 + c;
          if (r === startRow && !b[f2]) pseudo.push({ from: i, to: f2 });
        }
      }
      for (const dc of [-1, 1]) {
        const nr = r + dir;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const t = nr * 8 + nc;
        if (b[t] && pieceColor(b[t]) === enemy) {
          if (nr === promoRow) pseudo.push({ from: i, to: t, promo: 'q' });
          else pseudo.push({ from: i, to: t });
        } else if (st.enPassant === t) {
          pseudo.push({ from: i, to: t, epCapture: r * 8 + nc });
        }
      }
    } else if (type === 'n') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const t = nr * 8 + nc;
        if (!b[t] || pieceColor(b[t]) === enemy) pseudo.push({ from: i, to: t });
      }
    } else if (type === 'b' || type === 'r' || type === 'q') {
      const dirs = [];
      if (type === 'b' || type === 'q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
      if (type === 'r' || type === 'q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const t = nr * 8 + nc;
          if (!b[t]) pseudo.push({ from: i, to: t });
          else {
            if (pieceColor(b[t]) === enemy) pseudo.push({ from: i, to: t });
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    } else if (type === 'k') {
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const t = nr * 8 + nc;
          if (!b[t] || pieceColor(b[t]) === enemy) pseudo.push({ from: i, to: t });
        }
      }
      const row = color === 'w' ? 7 : 0;
      if (r === row && c === 4 && !isAttacked(b, i, enemy)) {
        const canK = color === 'w' ? st.castling.wK : st.castling.bK;
        const canQ = color === 'w' ? st.castling.wQ : st.castling.bQ;
        if (canK && !b[row * 8 + 5] && !b[row * 8 + 6]) {
          if (!isAttacked(b, row * 8 + 5, enemy) && !isAttacked(b, row * 8 + 6, enemy)) {
            pseudo.push({ from: i, to: row * 8 + 6, castle: 'K' });
          }
        }
        if (canQ && !b[row * 8 + 1] && !b[row * 8 + 2] && !b[row * 8 + 3]) {
          if (!isAttacked(b, row * 8 + 3, enemy) && !isAttacked(b, row * 8 + 2, enemy)) {
            pseudo.push({ from: i, to: row * 8 + 2, castle: 'Q' });
          }
        }
      }
    }
  }

  return pseudo.filter((m) => {
    const next = applyMove(st, m);
    const kSq = findKing(next.board, color);
    return kSq !== -1 && !isAttacked(next.board, kSq, enemy);
  });
}

function sqName(sq) {
  return 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8));
}

function evaluateStatus() {
  const color = game.turn;
  const enemy = color === 'w' ? 'b' : 'w';
  const moves = legalMovesFor(game, color);
  const kSq = findKing(game.board, color);
  const inCheck = kSq !== -1 && isAttacked(game.board, kSq, enemy);

  byId('chess-turn').textContent = color === 'w' ? '白方' : '黑方';
  if (moves.length === 0) {
    gameOver = true;
    if (inCheck) {
      const winner = enemy === 'w' ? '白方' : '黑方';
      byId('chess-status').textContent = '將死！' + winner + '勝';
      if (enemy === 'w') state.chess.winsWhite += 1;
      else state.chess.winsBlack += 1;
      storage.scheduleSave();
      showBanner('對局結束：將死！' + winner + '獲勝。', 'success');
    } else {
      byId('chess-status').textContent = '逼和（平手）';
      showBanner('對局結束：逼和（平手）。', '');
    }
  } else if (inCheck) {
    byId('chess-status').textContent = '將軍！';
  } else {
    byId('chess-status').textContent = thinking ? 'AI 思考中…' : '進行中';
  }
  return { inCheck, kSq };
}

function render() {
  const { inCheck, kSq } = evaluateStatus();
  const boardEl = byId('chess-board');
  clearEl(boardEl);

  for (let viewIdx = 0; viewIdx < 64; viewIdx += 1) {
    const sq = flipped ? 63 - viewIdx : viewIdx;
    const r = Math.floor(sq / 8);
    const c = sq % 8;
    const classes = ['chess-square', (r + c) % 2 === 0 ? 'light' : 'dark'];
    if (lastMove && (lastMove.from === sq || lastMove.to === sq)) classes.push('last-move');
    if (selectedSq === sq) classes.push('selected');
    if (inCheck && sq === kSq) classes.push('in-check');

    const btn = createEl('button', classes.join(' '));
    btn.type = 'button';
    btn.setAttribute('aria-label', sqName(sq));

    const p = game.board[sq];
    if (p) btn.appendChild(createChessPieceSvg(p));

    if (legalTargets.some((m) => m.to === sq)) {
      btn.appendChild(createEl('span', p ? 'legal-ring' : 'legal-dot'));
    }

    btn.addEventListener('click', () => handleSquareClick(sq));
    boardEl.appendChild(btn);
  }

  byId('chess-captured-w').textContent = capturedByW.length ? capturedByW.map((p) => GLYPHS[p]).join(' ') : '無';
  byId('chess-captured-b').textContent = capturedByB.length ? capturedByB.map((p) => GLYPHS[p]).join(' ') : '無';

  const logEl = byId('chess-history');
  clearEl(logEl);
  moveLabels.forEach((lbl) => logEl.appendChild(createEl('li', '', lbl)));

  byId('chess-wins-w').textContent = String(state.chess.winsWhite);
  byId('chess-wins-b').textContent = String(state.chess.winsBlack);
  byId('chess-undo').disabled = thinking || history.length === 0;
}

function commitMove(move) {
  const piece = game.board[move.from];
  const captured = move.epCapture !== undefined ? game.board[move.epCapture] : game.board[move.to];
  history.push({
    game: cloneState(game),
    lastMove,
    capturedByW: capturedByW.slice(),
    capturedByB: capturedByB.slice()
  });

  if (captured) {
    if (isWhite(piece)) capturedByW.push(captured);
    else capturedByB.push(captured);
  }

  moveLabels.push((isWhite(piece) ? '白 ' : '黑 ') + GLYPHS[piece] + ' ' + sqName(move.from) + '→' + sqName(move.to));
  game = applyMove(game, move);
  lastMove = { from: move.from, to: move.to };
  selectedSq = -1;
  legalTargets = [];
  render();

  if (!gameOver && byId('chess-mode').value === 'ai' && game.turn === 'b') {
    requestAiMove();
  }
}

async function requestAiMove() {
  thinking = true;
  render();
  const diff = Number(byId('chess-difficulty').value) || 2;
  try {
    const res = await workerBridge.request('chessBestMove', { state: cloneState(game), difficulty: diff });
    thinking = false;
    if (res && res.move && !gameOver && game.turn === 'b') commitMove(res.move);
    else render();
  } catch (_err) {
    thinking = false;
    render();
  }
}

function handleSquareClick(sq) {
  if (gameOver || thinking) return;
  if (byId('chess-mode').value === 'ai' && game.turn === 'b') return;

  const matchMove = legalTargets.find((m) => m.to === sq);
  if (matchMove) {
    commitMove(matchMove);
    return;
  }

  const p = game.board[sq];
  if (p && pieceColor(p) === game.turn) {
    selectedSq = sq;
    legalTargets = legalMovesFor(game, game.turn).filter((m) => m.from === sq);
  } else {
    selectedSq = -1;
    legalTargets = [];
  }
  render();
}

function undoMove() {
  if (thinking || history.length === 0) return;
  const steps = byId('chess-mode').value === 'ai' && history.length >= 2 ? 2 : 1;
  for (let i = 0; i < steps && history.length > 0; i += 1) {
    const prev = history.pop();
    game = prev.game;
    lastMove = prev.lastMove;
    capturedByW = prev.capturedByW;
    capturedByB = prev.capturedByB;
    moveLabels.pop();
  }
  selectedSq = -1;
  legalTargets = [];
  gameOver = false;
  showBanner('', '');
  render();
}

function syncAiSelectState() {
  const isAi = byId('chess-mode').value === 'ai';
  byId('chess-difficulty').disabled = !isAi;
}

function newGame() {
  game = {
    board: INIT_BOARD.slice(),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null
  };
  history = [];
  moveLabels = [];
  capturedByW = [];
  capturedByB = [];
  selectedSq = -1;
  legalTargets = [];
  lastMove = null;
  thinking = false;
  gameOver = false;
  showBanner('', '');
  render();
}

/* ==================== 啟動與事件綁定 ==================== */

applyTheme(state.theme);
byId('chess-mode').value = state.chess.mode || 'ai';
byId('chess-difficulty').value = String(state.chess.difficulty || 2);
syncAiSelectState();

byId('btn-theme').addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  storage.scheduleSave();
});

byId('chess-new').addEventListener('click', newGame);
byId('chess-undo').addEventListener('click', undoMove);
byId('chess-flip').addEventListener('click', () => {
  flipped = !flipped;
  render();
});

byId('chess-mode').addEventListener('change', () => {
  state.chess.mode = byId('chess-mode').value;
  syncAiSelectState();
  storage.scheduleSave();
  newGame();
});

byId('chess-difficulty').addEventListener('change', () => {
  state.chess.difficulty = Number(byId('chess-difficulty').value) || 2;
  storage.scheduleSave();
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
  a.download = 'chess-3d-save.json';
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
  storage.resetAll();
  showBanner('已重置本機存檔。', '');
  window.location.reload();
});

if (storage.lastNotice) showBanner(storage.lastNotice, 'error');
newGame();
