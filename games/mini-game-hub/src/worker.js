/**
 * 西洋棋 AI 背景運算 Web Worker (worker.js)
 * ------------------------------------------------------------
 * 採用 Alpha-Beta Pruning Minimax 與子力／位置評估表，
 * 避免搜尋過程阻塞主執行緒造成畫面卡頓。
 */
'use strict';

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000
};

const PAWN_TABLE = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 25, 25, 10,  5,  5,
   0,  0,  0, 20, 20,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0
];

const KNIGHT_TABLE = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50
];

const BISHOP_TABLE = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-10,-10,-10,-10,-10,-20
];

const ROOK_TABLE = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0
];

function isWhitePiece(p) {
  return p && p === p.toUpperCase();
}

function getPieceColor(p) {
  if (!p) return null;
  return isWhitePiece(p) ? 'w' : 'b';
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function cloneChessState(st) {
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

function findKing(board, color) {
  const target = color === 'w' ? 'K' : 'k';
  for (let i = 0; i < 64; i += 1) {
    if (board[i] === target) return i;
  }
  return -1;
}

function isSquareAttacked(board, sq, byColor) {
  const r = Math.floor(sq / 8);
  const c = sq % 8;

  const pawnDir = byColor === 'w' ? 1 : -1;
  const pawnChar = byColor === 'w' ? 'P' : 'p';
  for (const dc of [-1, 1]) {
    const pr = r + pawnDir;
    const pc = c + dc;
    if (inBounds(pr, pc) && board[pr * 8 + pc] === pawnChar) return true;
  }

  const knightChar = byColor === 'w' ? 'N' : 'n';
  const kMoves = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  for (let i = 0; i < kMoves.length; i += 1) {
    const nr = r + kMoves[i][0];
    const nc = c + kMoves[i][1];
    if (inBounds(nr, nc) && board[nr * 8 + nc] === knightChar) return true;
  }

  const kingChar = byColor === 'w' ? 'K' : 'k';
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr * 8 + nc] === kingChar) return true;
    }
  }

  const rookChar = byColor === 'w' ? 'R' : 'r';
  const queenChar = byColor === 'w' ? 'Q' : 'q';
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p === rookChar || p === queenChar) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  const bishopChar = byColor === 'w' ? 'B' : 'b';
  for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr * 8 + nc];
      if (p) {
        if (p === bishopChar || p === queenChar) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

function applyChessMove(st, move) {
  const next = cloneChessState(st);
  const { from, to, promo, castle, epCapture } = move;
  const piece = next.board[from];
  const color = getPieceColor(piece);

  next.board[from] = null;
  if (epCapture !== null && epCapture !== undefined) {
    next.board[epCapture] = null;
  }
  next.board[to] = promo ? (color === 'w' ? promo.toUpperCase() : promo.toLowerCase()) : piece;

  if (castle === 'K') {
    const row = color === 'w' ? 7 : 0;
    next.board[row * 8 + 5] = next.board[row * 8 + 7];
    next.board[row * 8 + 7] = null;
  } else if (castle === 'Q') {
    const row = color === 'w' ? 7 : 0;
    next.board[row * 8 + 3] = next.board[row * 8 + 0];
    next.board[row * 8 + 0] = null;
  }

  if (piece === 'K') { next.castling.wK = false; next.castling.wQ = false; }
  if (piece === 'k') { next.castling.bK = false; next.castling.bQ = false; }
  if (from === 56 || to === 56) next.castling.wQ = false;
  if (from === 63 || to === 63) next.castling.wK = false;
  if (from === 0 || to === 0) next.castling.bQ = false;
  if (from === 7 || to === 7) next.castling.bK = false;

  next.enPassant = null;
  if (piece.toLowerCase() === 'p' && Math.abs(Math.floor(to / 8) - Math.floor(from / 8)) === 2) {
    next.enPassant = (from + to) / 2;
  }

  next.turn = color === 'w' ? 'b' : 'w';
  return next;
}

function generatePseudoMoves(st, color) {
  const moves = [];
  const enemy = color === 'w' ? 'b' : 'w';
  const board = st.board;

  for (let i = 0; i < 64; i += 1) {
    const p = board[i];
    if (!p || getPieceColor(p) !== color) continue;
    const type = p.toLowerCase();
    const r = Math.floor(i / 8);
    const c = i % 8;

    if (type === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;
      const f1 = (r + dir) * 8 + c;
      if (inBounds(r + dir, c) && !board[f1]) {
        if (r + dir === promoRow) moves.push({ from: i, to: f1, promo: 'q' });
        else {
          moves.push({ from: i, to: f1 });
          const f2 = (r + dir * 2) * 8 + c;
          if (r === startRow && !board[f2]) moves.push({ from: i, to: f2 });
        }
      }
      for (const dc of [-1, 1]) {
        const nr = r + dir;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const target = nr * 8 + nc;
        if (board[target] && getPieceColor(board[target]) === enemy) {
          if (nr === promoRow) moves.push({ from: i, to: target, promo: 'q' });
          else moves.push({ from: i, to: target });
        } else if (st.enPassant === target) {
          moves.push({ from: i, to: target, epCapture: r * 8 + nc });
        }
      }
    } else if (type === 'n') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const t = nr * 8 + nc;
        if (!board[t] || getPieceColor(board[t]) === enemy) moves.push({ from: i, to: t });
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
          if (!board[t]) moves.push({ from: i, to: t });
          else {
            if (getPieceColor(board[t]) === enemy) moves.push({ from: i, to: t });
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
          if (!board[t] || getPieceColor(board[t]) === enemy) moves.push({ from: i, to: t });
        }
      }
      const row = color === 'w' ? 7 : 0;
      if (r === row && c === 4 && !isSquareAttacked(board, i, enemy)) {
        const canK = color === 'w' ? st.castling.wK : st.castling.bK;
        const canQ = color === 'w' ? st.castling.wQ : st.castling.bQ;
        if (canK && !board[row * 8 + 5] && !board[row * 8 + 6]) {
          if (!isSquareAttacked(board, row * 8 + 5, enemy) && !isSquareAttacked(board, row * 8 + 6, enemy)) {
            moves.push({ from: i, to: row * 8 + 6, castle: 'K' });
          }
        }
        if (canQ && !board[row * 8 + 1] && !board[row * 8 + 2] && !board[row * 8 + 3]) {
          if (!isSquareAttacked(board, row * 8 + 3, enemy) && !isSquareAttacked(board, row * 8 + 2, enemy)) {
            moves.push({ from: i, to: row * 8 + 2, castle: 'Q' });
          }
        }
      }
    }
  }

  return moves;
}

function generateLegalMoves(st, color) {
  const enemy = color === 'w' ? 'b' : 'w';
  return generatePseudoMoves(st, color).filter((m) => {
    const next = applyChessMove(st, m);
    const kingSq = findKing(next.board, color);
    return kingSq !== -1 && !isSquareAttacked(next.board, kingSq, enemy);
  });
}

function evaluateBoard(st) {
  let score = 0;
  for (let i = 0; i < 64; i += 1) {
    const p = st.board[i];
    if (!p) continue;
    const isW = isWhitePiece(p);
    const type = p.toLowerCase();
    const base = PIECE_VALUES[type] || 0;
    const idx = isW ? i : 63 - i;
    let bonus = 0;
    if (type === 'p') bonus = PAWN_TABLE[idx];
    else if (type === 'n') bonus = KNIGHT_TABLE[idx];
    else if (type === 'b') bonus = BISHOP_TABLE[idx];
    else if (type === 'r') bonus = ROOK_TABLE[idx];
    score += isW ? (base + bonus) : -(base + bonus);
  }
  return score;
}

function orderMoves(board, moves) {
  return moves.slice().sort((a, b) => {
    const ca = board[a.to] ? (PIECE_VALUES[board[a.to].toLowerCase()] || 0) : 0;
    const cb = board[b.to] ? (PIECE_VALUES[board[b.to].toLowerCase()] || 0) : 0;
    return cb - ca;
  });
}

function alphaBeta(st, depth, alpha, beta, maximizing) {
  if (depth === 0) return evaluateBoard(st);
  const color = st.turn;
  const moves = orderMoves(st.board, generateLegalMoves(st, color));
  if (moves.length === 0) {
    const enemy = color === 'w' ? 'b' : 'w';
    const kingSq = findKing(st.board, color);
    if (kingSq !== -1 && isSquareAttacked(st.board, kingSq, enemy)) {
      return maximizing ? -99999 - depth : 99999 + depth;
    }
    return 0;
  }

  if (maximizing) {
    let best = -Infinity;
    for (let i = 0; i < moves.length; i += 1) {
      const val = alphaBeta(applyChessMove(st, moves[i]), depth - 1, alpha, beta, false);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < moves.length; i += 1) {
    const val = alphaBeta(applyChessMove(st, moves[i]), depth - 1, alpha, beta, true);
    if (val < best) best = val;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

function findBestChessMove(st, difficulty) {
  const depth = Math.max(1, Math.min(3, Number(difficulty) || 2));
  const color = st.turn;
  const moves = orderMoves(st.board, generateLegalMoves(st, color));
  if (moves.length === 0) return null;

  const maximizing = color === 'w';
  let bestScore = maximizing ? -Infinity : Infinity;
  let candidates = [];

  for (let i = 0; i < moves.length; i += 1) {
    const move = moves[i];
    const val = alphaBeta(applyChessMove(st, move), depth - 1, -Infinity, Infinity, !maximizing);
    if (maximizing) {
      if (val > bestScore) { bestScore = val; candidates = [move]; }
      else if (val === bestScore) candidates.push(move);
    } else {
      if (val < bestScore) { bestScore = val; candidates = [move]; }
      else if (val === bestScore) candidates.push(move);
    }
  }

  return candidates[Math.floor(Math.random() * candidates.length)] || moves[0];
}

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'chessBestMove') {
    const move = findBestChessMove(msg.payload.state, msg.payload.difficulty);
    self.postMessage({ id: msg.id, type: 'chessMoveReady', payload: { move } });
  }
});
