import { RED, BLACK, PIECE_TYPES, PIECE_LABELS, oppositeColor } from './types.js';

export const XQ_ROWS = 10;
export const XQ_COLS = 9;

// 預設開局 FEN（標準象棋開局）
export const INITIAL_XIANGQI_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';

const CHAR_TO_PIECE = {
  K: { color: RED, type: PIECE_TYPES.KING },
  A: { color: RED, type: PIECE_TYPES.ADVISOR },
  B: { color: RED, type: PIECE_TYPES.ELEPHANT },
  R: { color: RED, type: PIECE_TYPES.CHARIOT },
  N: { color: RED, type: PIECE_TYPES.HORSE },
  C: { color: RED, type: PIECE_TYPES.CANNON },
  P: { color: RED, type: PIECE_TYPES.SOLDIER },
  k: { color: BLACK, type: PIECE_TYPES.KING },
  a: { color: BLACK, type: PIECE_TYPES.ADVISOR },
  b: { color: BLACK, type: PIECE_TYPES.ELEPHANT },
  r: { color: BLACK, type: PIECE_TYPES.CHARIOT },
  n: { color: BLACK, type: PIECE_TYPES.HORSE },
  c: { color: BLACK, type: PIECE_TYPES.CANNON },
  p: { color: BLACK, type: PIECE_TYPES.SOLDIER },
};

export function parseXiangqiFen(fen = INITIAL_XIANGQI_FEN) {
  const [boardPart, turnPart = 'w'] = fen.trim().split(/\s+/);
  const rows = boardPart.split('/');
  const board = Array.from({ length: XQ_ROWS }, () => Array(XQ_COLS).fill(null));

  for (let r = 0; r < XQ_ROWS && r < rows.length; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '9') {
        c += Number(ch);
      } else if (CHAR_TO_PIECE[ch]) {
        if (c < XQ_COLS) {
          board[r][c] = { ...CHAR_TO_PIECE[ch] };
        }
        c++;
      }
    }
  }

  return {
    mode: 'xiangqi',
    rows: XQ_ROWS,
    cols: XQ_COLS,
    board,
    turnColor: turnPart === 'b' ? BLACK : RED,
    noCaptureMoves: 0,
    inCheck: null,
    winnerColor: null, // RED | BLACK | 'draw' | null
    endReason: '',
    captured: { red: [], black: [] },
  };
}

export function createXiangqiState(fen = INITIAL_XIANGQI_FEN) {
  const state = parseXiangqiFen(fen);
  state.inCheck = isKingInCheck(state.board, state.turnColor) ? state.turnColor : null;
  return state;
}

export function cloneXiangqiState(state) {
  return {
    ...state,
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
    captured: {
      red: state.captured.red.map((p) => ({ ...p })),
      black: state.captured.black.map((p) => ({ ...p })),
    },
  };
}

export function inXqBounds(r, c) {
  return r >= 0 && r < XQ_ROWS && c >= 0 && c < XQ_COLS;
}

function inPalace(r, c, color) {
  if (c < 3 || c > 5) return false;
  return color === RED ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2);
}

function crossedRiver(r, color) {
  return color === RED ? r <= 4 : r >= 5;
}

export function findKing(board, color) {
  for (let r = 0; r < XQ_ROWS; r++) {
    for (let c = 3; c <= 5; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === PIECE_TYPES.KING) {
        return { r, c };
      }
    }
  }
  return null;
}

export function kingsFacingEachOther(board) {
  const redK = findKing(board, RED);
  const blackK = findKing(board, BLACK);
  if (!redK || !blackK || redK.c !== blackK.c) return false;
  for (let r = blackK.r + 1; r < redK.r; r++) {
    if (board[r][redK.c] !== null) return false;
  }
  return true;
}

function getPseudoMovesForPiece(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const { color, type } = piece;
  const moves = [];

  const pushIfValid = (nr, nc) => {
    if (!inXqBounds(nr, nc)) return;
    const t = board[nr][nc];
    if (!t || t.color !== color) moves.push({ r: nr, c: nc });
  };

  if (type === PIECE_TYPES.KING) {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (inPalace(nr, nc, color)) pushIfValid(nr, nc);
    }
  } else if (type === PIECE_TYPES.ADVISOR) {
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (inPalace(nr, nc, color)) pushIfValid(nr, nc);
    }
  } else if (type === PIECE_TYPES.ELEPHANT) {
    for (const [dr, dc] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) {
      const nr = r + dr;
      const nc = c + dc;
      const eyeR = r + dr / 2;
      const eyeC = c + dc / 2;
      if (!inXqBounds(nr, nc)) continue;
      // 不可過河
      if (crossedRiver(nr, color)) continue;
      // 塞象眼檢查
      if (board[eyeR][eyeC] !== null) continue;
      pushIfValid(nr, nc);
    }
  } else if (type === PIECE_TYPES.HORSE) {
    const horseSteps = [
      [-2, -1, -1, 0], [-2, 1, -1, 0],
      [2, -1, 1, 0], [2, 1, 1, 0],
      [-1, -2, 0, -1], [1, -2, 0, -1],
      [-1, 2, 0, 1], [1, 2, 0, 1],
    ];
    for (const [dr, dc, legDr, legDc] of horseSteps) {
      const legR = r + legDr;
      const legC = c + legDc;
      if (!inXqBounds(legR, legC) || board[legR][legC] !== null) continue; // 拐馬腳
      pushIfValid(r + dr, c + dc);
    }
  } else if (type === PIECE_TYPES.CHARIOT) {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let nr = r + dr;
      let nc = c + dc;
      while (inXqBounds(nr, nc)) {
        const t = board[nr][nc];
        if (!t) {
          moves.push({ r: nr, c: nc });
        } else {
          if (t.color !== color) moves.push({ r: nr, c: nc });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (type === PIECE_TYPES.CANNON) {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      let nr = r + dr;
      let nc = c + dc;
      let jumped = false;
      while (inXqBounds(nr, nc)) {
        const t = board[nr][nc];
        if (!jumped) {
          if (!t) {
            moves.push({ r: nr, c: nc });
          } else {
            jumped = true;
          }
        } else if (t) {
          if (t.color !== color) moves.push({ r: nr, c: nc });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (type === PIECE_TYPES.SOLDIER) {
    const forward = color === RED ? -1 : 1;
    pushIfValid(r + forward, c);
    if (crossedRiver(r, color)) {
      pushIfValid(r, c - 1);
      pushIfValid(r, c + 1);
    }
  }

  return moves;
}

export function isKingInCheck(board, kingColor) {
  const king = findKing(board, kingColor);
  if (!king) return true;
  if (kingsFacingEachOther(board)) return true;

  const opp = oppositeColor(kingColor);
  for (let r = 0; r < XQ_ROWS; r++) {
    for (let c = 0; c < XQ_COLS; c++) {
      const p = board[r][c];
      if (!p || p.color !== opp) continue;
      const targets = getPseudoMovesForPiece(board, r, c);
      if (targets.some((t) => t.r === king.r && t.c === king.c)) {
        return true;
      }
    }
  }
  return false;
}

export function getXiangqiLegalTargets(state, r, c) {
  const piece = state.board[r]?.[c];
  if (!piece || piece.color !== state.turnColor) return [];
  const pseudo = getPseudoMovesForPiece(state.board, r, c);
  const legal = [];

  for (const t of pseudo) {
    const savedTarget = state.board[t.r][t.c];
    state.board[t.r][t.c] = piece;
    state.board[r][c] = null;

    const illegal = kingsFacingEachOther(state.board) || isKingInCheck(state.board, piece.color);

    state.board[r][c] = piece;
    state.board[t.r][t.c] = savedTarget;

    if (!illegal) {
      legal.push({
        r: t.r,
        c: t.c,
        kind: savedTarget ? 'capture' : 'move',
      });
    }
  }

  return legal;
}

export function getAllXiangqiLegalMoves(state) {
  if (state.winnerColor !== null) return [];
  const moves = [];
  for (let r = 0; r < XQ_ROWS; r++) {
    for (let c = 0; c < XQ_COLS; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== state.turnColor) continue;
      const targets = getXiangqiLegalTargets(state, r, c);
      for (const t of targets) {
        moves.push({
          from: { r, c },
          to: { r: t.r, c: t.c },
          isCapture: t.kind === 'capture',
        });
      }
    }
  }
  return moves;
}

// 產生標準中文棋譜記法（例如：炮二平五、馬八進七）
export function formatXiangqiNotation(board, from, to) {
  const piece = board[from.r]?.[from.c];
  if (!piece) return '';
  const label = PIECE_LABELS[piece.color][piece.type];
  const redNums = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
  const blackNums = ['１', '２', '３', '４', '５', '６', '７', '８', '９'];
  const numMap = piece.color === RED ? redNums : blackNums;

  const colFrom = numMap[from.c];
  const colTo = numMap[to.c];

  if (from.r === to.r) {
    return `${label}${colFrom}平${colTo}`;
  }

  const isAdvance = piece.color === RED ? to.r < from.r : to.r > from.r;
  const dirChar = isAdvance ? '進' : '退';

  // 直行子（帥/將、車、炮、兵/卒）用步數；斜行子（士、象、馬）用目標路數
  const isStraight = [
    PIECE_TYPES.KING,
    PIECE_TYPES.CHARIOT,
    PIECE_TYPES.CANNON,
    PIECE_TYPES.SOLDIER,
  ].includes(piece.type);

  if (isStraight) {
    const steps = Math.abs(to.r - from.r);
    const stepStr = piece.color === RED ? ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'][steps] : String(steps);
    return `${label}${colFrom}${dirChar}${stepStr}`;
  }

  return `${label}${colFrom}${dirChar}${colTo}`;
}

export function applyXiangqiMove(prevState, move) {
  const state = cloneXiangqiState(prevState);
  if (state.winnerColor !== null) return { state, notation: '' };

  const { from, to } = move;
  const piece = state.board[from.r]?.[from.c];
  if (!piece || piece.color !== state.turnColor) {
    return { state: prevState, notation: '' };
  }

  const notation = formatXiangqiNotation(state.board, from, to);
  const target = state.board[to.r][to.c];

  if (target) {
    state.captured[target.color].push(target);
    state.noCaptureMoves = 0;
  } else {
    state.noCaptureMoves += 1;
  }

  state.board[to.r][to.c] = piece;
  state.board[from.r][from.c] = null;

  state.turnColor = oppositeColor(state.turnColor);
  state.inCheck = isKingInCheck(state.board, state.turnColor) ? state.turnColor : null;

  const nextMoves = getAllXiangqiLegalMoves(state);
  if (nextMoves.length === 0) {
    state.winnerColor = oppositeColor(state.turnColor);
    state.endReason = state.inCheck ? '絕殺！' : '困斃判負！';
  } else if (state.noCaptureMoves >= 60) {
    state.winnerColor = 'draw';
    state.endReason = '連續 60 步未吃子，和局';
  }

  return { state, notation };
}
