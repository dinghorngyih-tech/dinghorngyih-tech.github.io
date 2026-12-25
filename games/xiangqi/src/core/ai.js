import {
  RED,
  BLACK,
  PIECE_TYPES,
  PIECE_BASE_VALUE,
  DARK_RANK,
  AI_LEVELS,
  oppositeColor,
} from './types.js';
import {
  DARK_ROWS,
  DARK_COLS,
  getAllDarkLegalActions,
  applyDarkAction,
  canDarkCapture,
} from './darkChessEngine.js';
import {
  XQ_ROWS,
  XQ_COLS,
  getAllXiangqiLegalMoves,
  applyXiangqiMove,
  isKingInCheck,
} from './xiangqiEngine.js';

// ========================
// 1. 台灣暗棋 AI
// ========================
export function evaluateDarkState(state, aiSide) {
  const aiColor = state.sideColors[aiSide];
  const oppColor = state.sideColors[1 - aiSide];
  if (!aiColor || !oppColor) return 0;
  if (state.winnerSide === aiSide) return 100000;
  if (state.winnerSide === 1 - aiSide) return -100000;
  if (state.winnerSide === 'draw') return 0;

  let score = 0;
  const rankWeights = [0, 120, 320, 260, 380, 460, 620, 880];

  for (let r = 0; r < DARK_ROWS; r++) {
    for (let c = 0; c < DARK_COLS; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const w = rankWeights[p.rank] || 100;
      if (p.color === aiColor) {
        score += p.revealed ? w : w * 0.55;
      } else {
        score -= p.revealed ? w : w * 0.55;
      }
    }
  }
  return score;
}

export function chooseDarkAiAction(state, level = AI_LEVELS.ADVANCED) {
  const actions = getAllDarkLegalActions(state);
  if (actions.length === 0) return null;

  if (level === AI_LEVELS.NOVICE) {
    // 新手：優先吃子（偶爾隨機翻棋）
    const caps = actions.filter((a) => a.type === 'move' && a.isCapture);
    if (caps.length > 0 && Math.random() < 0.7) {
      return caps[Math.floor(Math.random() * caps.length)];
    }
    return actions[Math.floor(Math.random() * actions.length)];
  }

  const aiSide = state.turnSide;
  const aiColor = state.sideColors[aiSide];
  let bestAction = actions[0];
  let bestScore = -Infinity;

  for (const action of actions) {
    let score = 0;

    if (action.type === 'endCombo') {
      score = -50;
    } else if (action.type === 'flip') {
      // 翻棋風險與期望：周圍若有敵方高階子略扣分
      score = 45 + Math.random() * 12;
      if (aiColor) {
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = action.r + dr;
          const nc = action.c + dc;
          const adj = state.board[nr]?.[nc];
          if (adj && adj.revealed && adj.color !== aiColor) {
            score -= adj.rank * 6;
          }
        }
      }
    } else if (action.type === 'move') {
      const attacker = state.board[action.from.r][action.from.c];
      const target = state.board[action.to.r][action.to.c];

      if (action.isCapture && target) {
        const val = target.revealed ? (DARK_RANK[target.type] * 140) : 180;
        score += val;
      }

      // 模擬走一步檢查是否被對手立刻吃掉（進階/大師）
      const { state: nextState } = applyDarkAction(state, action);
      if (nextState.winnerSide === aiSide) return action;

      if (level === AI_LEVELS.MASTER) {
        let maxThreat = 0;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = action.to.r + dr;
          const nc = action.to.c + dc;
          const adj = nextState.board[nr]?.[nc];
          if (adj && adj.revealed && adj.color !== attacker.color) {
            if (canDarkCapture(adj, attacker, nextState.rules)) {
              maxThreat = Math.max(maxThreat, attacker.rank * 110);
            }
          }
        }
        score -= maxThreat;
      }

      // 主動靠近能吃的敵子
      if (!action.isCapture) {
        score += 10;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const adj = nextState.board[action.to.r + dr]?.[action.to.c + dc];
          if (adj && adj.revealed && adj.color !== attacker.color && canDarkCapture(attacker, adj, nextState.rules)) {
            score += adj.rank * 25;
          }
        }
      }

      score += Math.random() * 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  return bestAction;
}

// ========================
// 2. 傳統大盤象棋 AI & 覆盤評估
// ========================
export function evaluateXiangqiBoard(state, perspectiveColor = RED) {
  if (state.winnerColor === perspectiveColor) return 100000;
  if (state.winnerColor && state.winnerColor !== 'draw') return -100000;
  if (state.winnerColor === 'draw') return 0;

  let score = 0;
  for (let r = 0; r < XQ_ROWS; r++) {
    for (let c = 0; c < XQ_COLS; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      let val = PIECE_BASE_VALUE[p.type] || 0;

      // 位置加分：兵卒過河、馬炮車居中控制
      if (p.type === PIECE_TYPES.SOLDIER) {
        const crossed = p.color === RED ? r <= 4 : r >= 5;
        if (crossed) val += 90;
        if (c >= 3 && c <= 5) val += 25;
      } else if (p.type === PIECE_TYPES.HORSE || p.type === PIECE_TYPES.CANNON) {
        if (c >= 2 && c <= 6) val += 20;
      } else if (p.type === PIECE_TYPES.CHARIOT) {
        if (c >= 2 && c <= 6) val += 15;
      }

      score += p.color === perspectiveColor ? val : -val;
    }
  }

  if (state.inCheck === oppositeColor(perspectiveColor)) score += 35;
  if (state.inCheck === perspectiveColor) score -= 35;

  return score;
}

function orderXiangqiMoves(state, moves) {
  return moves
    .map((m) => {
      const target = state.board[m.to.r][m.to.c];
      const attacker = state.board[m.from.r][m.from.c];
      let priority = 0;
      if (target) {
        priority += (PIECE_BASE_VALUE[target.type] || 0) * 10 - (PIECE_BASE_VALUE[attacker.type] || 0);
      }
      return { m, priority };
    })
    .sort((a, b) => b.priority - a.priority)
    .map((x) => x.m);
}

function minimaxXiangqi(state, depth, alpha, beta, isMax, aiColor) {
  if (depth <= 0 || state.winnerColor !== null) {
    return evaluateXiangqiBoard(state, aiColor);
  }

  const moves = orderXiangqiMoves(state, getAllXiangqiLegalMoves(state)).slice(0, 28);
  if (moves.length === 0) {
    return state.turnColor === aiColor ? -99999 - depth : 99999 + depth;
  }

  if (isMax) {
    let maxVal = -Infinity;
    for (const m of moves) {
      const { state: next } = applyXiangqiMove(state, m);
      const val = minimaxXiangqi(next, depth - 1, alpha, beta, false, aiColor);
      if (val > maxVal) maxVal = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return maxVal;
  } else {
    let minVal = Infinity;
    for (const m of moves) {
      const { state: next } = applyXiangqiMove(state, m);
      const val = minimaxXiangqi(next, depth - 1, alpha, beta, true, aiColor);
      if (val < minVal) minVal = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return minVal;
  }
}

export function chooseXiangqiAiMove(state, level = AI_LEVELS.ADVANCED) {
  const moves = orderXiangqiMoves(state, getAllXiangqiLegalMoves(state));
  if (moves.length === 0) return null;

  if (level === AI_LEVELS.NOVICE) {
    const pool = moves.slice(0, Math.min(8, moves.length));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const depth = level === AI_LEVELS.MASTER ? 3 : 2;
  const aiColor = state.turnColor;
  const beam = moves.slice(0, level === AI_LEVELS.MASTER ? 22 : 26);

  let bestScore = -Infinity;
  let bestMoves = [];

  for (const m of beam) {
    const { state: next } = applyXiangqiMove(state, m);
    if (next.winnerColor === aiColor) return m;
    const val = minimaxXiangqi(next, depth - 1, -Infinity, Infinity, false, aiColor);
    if (val > bestScore) {
      bestScore = val;
      bestMoves = [m];
    } else if (val === bestScore) {
      bestMoves.push(m);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

// ========================
// 3. 勝率換算與覆盤著法品質標註
// ========================
export function scoreToRedWinRate(scoreFromRed) {
  // Sigmoid: score 400 ≈ 73%, 1000 ≈ 92%
  const clamped = Math.max(-3000, Math.min(3000, scoreFromRed));
  const prob = 1 / (1 + Math.exp(-clamped / 400));
  return Math.round(prob * 1000) / 10; // 0.0 ~ 100.0
}

/**
 * 依據該手前後勝率變化（以行棋方視角）標註著法品質
 * @returns {{ tag: string, label: string, color: string }}
 */
export function classifyMoveQuality(winRateDrop) {
  if (winRateDrop <= -8) return { tag: '!!', label: '妙手', color: '#10b981' };
  if (winRateDrop <= 1.5) return { tag: '!', label: '好手', color: '#3b82f6' };
  if (winRateDrop <= 6) return { tag: '?!', label: '疑問手', color: '#f59e0b' };
  if (winRateDrop <= 15) return { tag: '?', label: '緩手／失誤', color: '#f97316' };
  return { tag: '??', label: '漏著／大敗著', color: '#ef4444' };
}
