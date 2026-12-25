import { RED, BLACK, PIECE_TYPES, DARK_RANK, oppositeColor } from './types.js';

export const DARK_ROWS = 4;
export const DARK_COLS = 8;

const INITIAL_COMPOSITION = [
  { type: PIECE_TYPES.KING, count: 1 },
  { type: PIECE_TYPES.ADVISOR, count: 2 },
  { type: PIECE_TYPES.ELEPHANT, count: 2 },
  { type: PIECE_TYPES.CHARIOT, count: 2 },
  { type: PIECE_TYPES.HORSE, count: 2 },
  { type: PIECE_TYPES.CANNON, count: 2 },
  { type: PIECE_TYPES.SOLDIER, count: 5 },
];

export const DEFAULT_DARK_RULES = {
  allowCannonJumpDark: false, // 預設：禁止炮跳吃暗棋
  allowDarkCapture: false,    // 預設：禁止暗吃
  allowComboCapture: false,   // 預設：關閉連吃
};

export function createDarkDeck() {
  const deck = [];
  let id = 1;
  for (const color of [RED, BLACK]) {
    for (const item of INITIAL_COMPOSITION) {
      for (let i = 0; i < item.count; i++) {
        deck.push({
          id: `${color}_${item.type}_${id++}`,
          color,
          type: item.type,
          rank: DARK_RANK[item.type],
          revealed: false,
        });
      }
    }
  }
  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function createDarkState(customRules = {}) {
  const deck = createDarkDeck();
  const board = Array.from({ length: DARK_ROWS }, (_, r) =>
    Array.from({ length: DARK_COLS }, (_, c) => deck[r * DARK_COLS + c])
  );

  return {
    mode: 'dark',
    rows: DARK_ROWS,
    cols: DARK_COLS,
    board,
    rules: { ...DEFAULT_DARK_RULES, ...customRules },
    turnSide: 0, // 0 = Player 1 (or Human), 1 = Player 2 (or AI)
    sideColors: [null, null], // 首翻定色前為 null
    noProgressMoves: 0, // 50 步和局計數
    comboFrom: null, // 若開啟連吃，記錄連續吃子的座標 { r, c }
    positionCounts: {}, // 重複局面／長捉偵測
    winnerSide: null, // 0 | 1 | 'draw' | null
    endReason: '',
    captured: { red: [], black: [] },
  };
}

export function cloneDarkState(state) {
  return {
    ...state,
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
    rules: { ...state.rules },
    sideColors: [...state.sideColors],
    comboFrom: state.comboFrom ? { ...state.comboFrom } : null,
    positionCounts: { ...(state.positionCounts || {}) },
    captured: {
      red: state.captured.red.map((p) => ({ ...p })),
      black: state.captured.black.map((p) => ({ ...p })),
    },
  };
}

export function inDarkBounds(r, c) {
  return r >= 0 && r < DARK_ROWS && c >= 0 && c < DARK_COLS;
}

export function canDarkCapture(attacker, defender, rules) {
  if (!attacker || !defender) return false;
  if (!attacker.revealed) return false;

  // 若目標是蓋牌（暗棋）
  if (!defender.revealed) {
    if (attacker.type === PIECE_TYPES.CANNON) {
      return Boolean(rules.allowCannonJumpDark);
    }
    return Boolean(rules.allowDarkCapture);
  }

  // 明棋吃明棋必須不同色
  if (attacker.color === defender.color) return false;

  // 炮吃子（只要隔一子即可，不比大小）
  if (attacker.type === PIECE_TYPES.CANNON) return true;

  // 兵/卒吃帥/將；帥/將不吃兵/卒
  if (attacker.type === PIECE_TYPES.SOLDIER && defender.type === PIECE_TYPES.KING) {
    return true;
  }
  if (attacker.type === PIECE_TYPES.KING && defender.type === PIECE_TYPES.SOLDIER) {
    return false;
  }

  return attacker.rank >= defender.rank;
}

export function getDarkLegalTargetsForPiece(state, r, c) {
  const piece = state.board[r]?.[c];
  if (!piece || !piece.revealed) return [];
  const activeColor = state.sideColors[state.turnSide];
  if (activeColor && piece.color !== activeColor) return [];

  const targets = [];
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  if (piece.type === PIECE_TYPES.CANNON) {
    // 炮：相鄰空格可移動（非連吃狀態）；隔剛好一子可吃
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      if (inDarkBounds(nr, nc) && state.board[nr][nc] === null && !state.comboFrom) {
        targets.push({ r: nr, c: nc, kind: 'move' });
      }
      // 尋找砲台
      let jumped = false;
      nr = r + dr;
      nc = c + dc;
      while (inDarkBounds(nr, nc)) {
        const cell = state.board[nr][nc];
        if (!jumped) {
          if (cell !== null) jumped = true;
        } else {
          if (cell !== null) {
            if (canDarkCapture(piece, cell, state.rules)) {
              targets.push({ r: nr, c: nc, kind: 'capture' });
            }
            break;
          }
        }
        nr += dr;
        nc += dc;
      }
    }
    return targets;
  }

  // 一般棋子：上下左右一格
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inDarkBounds(nr, nc)) continue;
    const target = state.board[nr][nc];
    if (target === null) {
      if (!state.comboFrom) {
        targets.push({ r: nr, c: nc, kind: 'move' });
      }
    } else if (canDarkCapture(piece, target, state.rules)) {
      targets.push({ r: nr, c: nc, kind: 'capture' });
    }
  }

  return targets;
}

export function getAllDarkLegalActions(state) {
  if (state.winnerSide !== null) return [];
  const actions = [];

  // 連吃狀態：只能用 comboFrom 繼續吃，或選擇結束連吃
  if (state.comboFrom) {
    const { r, c } = state.comboFrom;
    const caps = getDarkLegalTargetsForPiece(state, r, c).filter((t) => t.kind === 'capture');
    for (const t of caps) {
      actions.push({ type: 'move', from: { r, c }, to: { r: t.r, c: t.c }, isCapture: true });
    }
    actions.push({ type: 'endCombo' });
    return actions;
  }

  const activeColor = state.sideColors[state.turnSide];

  for (let r = 0; r < DARK_ROWS; r++) {
    for (let c = 0; c < DARK_COLS; c++) {
      const piece = state.board[r][c];
      if (!piece) continue;
      if (!piece.revealed) {
        actions.push({ type: 'flip', r, c });
      } else if (!activeColor || piece.color === activeColor) {
        const targets = getDarkLegalTargetsForPiece(state, r, c);
        for (const t of targets) {
          actions.push({
            type: 'move',
            from: { r, c },
            to: { r: t.r, c: t.c },
            isCapture: t.kind === 'capture',
          });
        }
      }
    }
  }

  return actions;
}

export function countRemainingByColor(state) {
  let red = 0;
  let black = 0;
  for (let r = 0; r < DARK_ROWS; r++) {
    for (let c = 0; c < DARK_COLS; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      if (p.color === RED) red++;
      else black++;
    }
  }
  return { red, black };
}

export function getDarkPositionKey(state) {
  const cells = [];
  for (let r = 0; r < DARK_ROWS; r++) {
    for (let c = 0; c < DARK_COLS; c++) {
      const p = state.board[r][c];
      if (!p) cells.push('.');
      else if (!p.revealed) cells.push('?');
      else cells.push(`${p.color[0]}${p.type[0]}${p.rank}`);
    }
  }
  const combo = state.comboFrom ? `${state.comboFrom.r},${state.comboFrom.c}` : '-';
  return `${state.turnSide}|${combo}|${cells.join(',')}`;
}

function recordDarkPositionAndCheckRepetition(state) {
  const key = getDarkPositionKey(state);
  const nextCount = (state.positionCounts[key] || 0) + 1;
  state.positionCounts[key] = nextCount;
  if (nextCount >= 3) {
    state.winnerSide = 'draw';
    state.endReason = '三次重複局面（長捉／來回），和局';
    return true;
  }
  return false;
}

export function applyDarkAction(prevState, action) {
  const state = cloneDarkState(prevState);
  if (state.winnerSide !== null) return { state, note: '' };

  let note = '';

  if (action.type === 'endCombo') {
    state.comboFrom = null;
    state.turnSide = 1 - state.turnSide;
    recordDarkPositionAndCheckRepetition(state);
    checkDarkEnd(state);
    return { state, note: '結束連吃' };
  }

  if (action.type === 'flip') {
    const piece = state.board[action.r]?.[action.c];
    if (!piece || piece.revealed) return { state: prevState, note: '' };
    piece.revealed = true;
    state.noProgressMoves = 0;
    state.positionCounts = {};

    // 首翻定色
    if (state.sideColors[0] === null) {
      state.sideColors[state.turnSide] = piece.color;
      state.sideColors[1 - state.turnSide] = oppositeColor(piece.color);
    }

    note = `翻開 (${action.r + 1},${action.c + 1})`;
    state.turnSide = 1 - state.turnSide;
    checkDarkEnd(state);
    return { state, note };
  }

  if (action.type === 'move') {
    const { from, to } = action;
    const attacker = state.board[from.r]?.[from.c];
    const target = state.board[to.r]?.[to.c];
    if (!attacker || !attacker.revealed) return { state: prevState, note: '' };

    const isCapture = target !== null;

    // 若開啟暗吃且吃到自己的蓋牌：直接把蓋牌移走（或吃掉）；此處依標準台灣暗棋，吃蓋牌需先揭露結果
    if (isCapture) {
      target.revealed = true;
      // 暗吃若誤吃己方棋子，等同陣亡（進 captured）；若敵方棋子且無法吃（如暗吃高階子），有些規則反殺，這裡採「吃掉目標，若暗吃且己方等級較低且非兵吃帥則改為己方陣亡」
      if (target.color === attacker.color) {
        // 暗吃自家人：雙方皆移除或目標被吃
        state.captured[target.color].push(target);
        state.board[to.r][to.c] = attacker;
        state.board[from.r][from.c] = null;
      } else {
        state.captured[target.color].push(target);
        state.board[to.r][to.c] = attacker;
        state.board[from.r][from.c] = null;
      }
      state.noProgressMoves = 0;
      state.positionCounts = {};
      note = `吃子 (${from.r + 1},${from.c + 1})→(${to.r + 1},${to.c + 1})`;

      // 檢查連吃
      if (state.rules.allowComboCapture) {
        state.comboFrom = { r: to.r, c: to.c };
        const moreCaps = getDarkLegalTargetsForPiece(state, to.r, to.c).filter((t) => t.kind === 'capture');
        if (moreCaps.length > 0) {
          checkDarkEnd(state);
          return { state, note };
        }
      }
      state.comboFrom = null;
    } else {
      state.board[to.r][to.c] = attacker;
      state.board[from.r][from.c] = null;
      state.noProgressMoves += 1;
      note = `移動 (${from.r + 1},${from.c + 1})→(${to.r + 1},${to.c + 1})`;
    }

    state.turnSide = 1 - state.turnSide;
    if (!isCapture) {
      recordDarkPositionAndCheckRepetition(state);
    }
    checkDarkEnd(state);
    return { state, note };
  }

  return { state: prevState, note: '' };
}

function checkDarkEnd(state) {
  if (state.winnerSide !== null) return;
  if (state.sideColors[0] !== null) {
    const counts = countRemainingByColor(state);
    const side0Color = state.sideColors[0];
    const side1Color = state.sideColors[1];

    if (counts[side0Color] === 0) {
      state.winnerSide = 1;
      state.endReason = '對方棋子已全數被吃光';
      return;
    }
    if (counts[side1Color] === 0) {
      state.winnerSide = 0;
      state.endReason = '對方棋子已全數被吃光';
      return;
    }
  }

  if (state.noProgressMoves >= 50) {
    state.winnerSide = 'draw';
    state.endReason = '連續 50 步未翻棋且未吃子，和局';
    return;
  }

  // 若輪到某方已無任何合法步（無暗棋可翻且無子可走）
  const nextActions = getAllDarkLegalActions(state);
  if (nextActions.length === 0) {
    state.winnerSide = 1 - state.turnSide;
    state.endReason = '無子可動，困斃判負';
  }
}
