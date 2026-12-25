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
// 1. 台灣暗棋 AI（支援不完全資訊期望值 + 多層 Minimax 追殺/避險）
// ========================
const DARK_PIECE_VALUES = [0, 140, 360, 270, 400, 500, 680, 920];

function isDarkSquareThreatened(state, r, c, defender) {
  if (!defender || !defender.revealed) return 0;
  let maxAttackerVal = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (const [dr, dc] of dirs) {
    // 1. 相鄰敵子
    const nr = r + dr;
    const nc = c + dc;
    const adj = state.board[nr]?.[nc];
    if (adj && adj.revealed && adj.color !== defender.color) {
      if (canDarkCapture(adj, defender, state.rules)) {
        maxAttackerVal = Math.max(maxAttackerVal, DARK_PIECE_VALUES[defender.rank] || 140);
      }
    }

    // 2. 敵方炮隔山打牛威脅
    let jumped = false;
    let cr = r + dr;
    let cc = c + dc;
    while (cr >= 0 && cr < DARK_ROWS && cc >= 0 && cc < DARK_COLS) {
      const cell = state.board[cr][cc];
      if (!jumped) {
        if (cell !== null) jumped = true;
      } else if (cell !== null) {
        if (cell.revealed && cell.color !== defender.color && cell.type === PIECE_TYPES.CANNON) {
          maxAttackerVal = Math.max(maxAttackerVal, DARK_PIECE_VALUES[defender.rank] || 140);
        }
        break;
      }
      cr += dr;
      cc += dc;
    }
  }
  return maxAttackerVal;
}

export function evaluateDarkState(state, aiSide, fairMode = false) {
  const aiColor = state.sideColors[aiSide];
  const oppColor = state.sideColors[1 - aiSide];
  if (!aiColor || !oppColor) return 0;
  if (state.winnerSide === aiSide) return 100000;
  if (state.winnerSide === 1 - aiSide) return -100000;
  if (state.winnerSide === 'draw') return 0;

  let score = 0;
  const aiPieces = [];
  const oppPieces = [];

  for (let r = 0; r < DARK_ROWS; r++) {
    for (let c = 0; c < DARK_COLS; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const w = DARK_PIECE_VALUES[p.rank] || 100;
      if (!p.revealed) {
        if (!fairMode) {
          score += p.color === aiColor ? w * 0.55 : -w * 0.55;
        }
        continue;
      }
      if (p.color === aiColor) {
        score += w;
        aiPieces.push({ p, r, c });
      } else {
        score -= w;
        oppPieces.push({ p, r, c });
      }
    }
  }

  // 戰術加權：受威脅懲罰 + 殘局追殺距離引導
  for (const { p, r, c } of aiPieces) {
    const threat = isDarkSquareThreatened(state, r, c, p);
    if (threat > 0) {
      // 輪到自己走時有機會逃走，輪到對手走時幾乎必死
      score -= state.turnSide === aiSide ? threat * 0.35 : threat * 0.72;
    }

    // 主動逼近可吃掉的敵方明棋
    let bestChase = 0;
    for (const opp of oppPieces) {
      if (canDarkCapture(p, opp.p, state.rules)) {
        const dist = Math.abs(r - opp.r) + Math.abs(c - opp.c);
        const val = (DARK_PIECE_VALUES[opp.p.rank] || 120) / (dist + 1);
        if (val > bestChase) bestChase = val;
      }
    }
    score += bestChase * 0.18;
  }

  for (const { p, r, c } of oppPieces) {
    const threat = isDarkSquareThreatened(state, r, c, p);
    if (threat > 0) {
      score += state.turnSide === aiSide ? threat * 0.65 : threat * 0.25;
    }
  }

  return score;
}

function getRevealedDarkMoves(state) {
  return getAllDarkLegalActions(state).filter((a) => a.type === 'move' || a.type === 'endCombo');
}

function orderDarkMoves(state, actions) {
  return actions
    .map((a) => {
      let prio = 0;
      if (a.type === 'move') {
        const target = state.board[a.to.r][a.to.c];
        const attacker = state.board[a.from.r][a.from.c];
        if (a.isCapture && target) {
          prio += (target.revealed ? DARK_PIECE_VALUES[target.type] || 140 : 180) * 4;
        }
        if (attacker && isDarkSquareThreatened(state, a.from.r, a.from.c, attacker) > 0) {
          prio += (DARK_PIECE_VALUES[attacker.rank] || 120) * 2;
        }
      }
      return { a, prio };
    })
    .sort((x, y) => y.prio - x.prio)
    .map((x) => x.a);
}

function darkMinimax(state, depth, alpha, beta, isMax, aiSide) {
  if (depth <= 0 || state.winnerSide !== null) {
    return evaluateDarkState(state, aiSide, true);
  }

  const moves = orderDarkMoves(state, getRevealedDarkMoves(state)).slice(0, 14);
  if (moves.length === 0) {
    return evaluateDarkState(state, aiSide, true);
  }

  if (isMax) {
    let maxVal = -Infinity;
    for (const m of moves) {
      const { state: next } = applyDarkAction(state, m);
      const nextIsMax = next.turnSide === aiSide;
      const val = darkMinimax(next, depth - 1, alpha, beta, nextIsMax, aiSide);
      if (val > maxVal) maxVal = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return maxVal;
  } else {
    let minVal = Infinity;
    for (const m of moves) {
      const { state: next } = applyDarkAction(state, m);
      const nextIsMax = next.turnSide === aiSide;
      const val = darkMinimax(next, depth - 1, alpha, beta, nextIsMax, aiSide);
      if (val < minVal) minVal = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return minVal;
  }
}

function scoreDarkFlipAction(state, action, aiSide) {
  const aiColor = state.sideColors[aiSide];
  if (!aiColor) {
    // 首翻優先選中央或邊緣安全格
    const centerDist = Math.abs(action.r - 1.5) + Math.abs(action.c - 3.5);
    return 60 - centerDist * 3 + Math.random() * 6;
  }

  let score = 35;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (const [dr, dc] of dirs) {
    const adj = state.board[action.r + dr]?.[action.c + dc];
    if (!adj || !adj.revealed) continue;
    if (adj.color === aiColor) {
      // 旁邊有己方大子保護，翻開較安全
      score += adj.rank * 11;
    } else {
      // 旁邊有敵方大子，翻開容易送子
      score -= adj.rank * 16;
    }
  }

  // 檢查是否在敵方炮的射程內（隔一子）
  for (const [dr, dc] of dirs) {
    let jumped = false;
    let cr = action.r + dr;
    let cc = action.c + dc;
    while (cr >= 0 && cr < DARK_ROWS && cc >= 0 && cc < DARK_COLS) {
      const cell = state.board[cr][cc];
      if (!jumped) {
        if (cell !== null) jumped = true;
      } else if (cell !== null) {
        if (cell.revealed && cell.color !== aiColor && cell.type === PIECE_TYPES.CANNON) {
          score -= 35;
        }
        break;
      }
      cr += dr;
      cc += dc;
    }
  }

  return score + Math.random() * 4;
}

export function chooseDarkAiAction(state, level = AI_LEVELS.ADVANCED) {
  const actions = getAllDarkLegalActions(state);
  if (actions.length === 0) return null;

  if (level === AI_LEVELS.NOVICE) {
    const caps = actions.filter((a) => a.type === 'move' && a.isCapture);
    if (caps.length > 0 && Math.random() < 0.7) {
      return caps[Math.floor(Math.random() * caps.length)];
    }
    return actions[Math.floor(Math.random() * actions.length)];
  }

  const aiSide = state.turnSide;
  const depth = level === AI_LEVELS.MASTER ? 3 : 2;
  const currentEval = evaluateDarkState(state, aiSide, true);

  let bestAction = actions[0];
  let bestScore = -Infinity;

  const moveActions = orderDarkMoves(state, actions.filter((a) => a.type === 'move' || a.type === 'endCombo')).slice(0, 18);
  const flipActions = actions.filter((a) => a.type === 'flip');

  // 1. 評估所有明棋走法（含 2~3 層 Minimax 推演）
  for (const action of moveActions) {
    const { state: next } = applyDarkAction(state, action);
    if (next.winnerSide === aiSide) return action;

    const nextIsMax = next.turnSide === aiSide;
    let val = darkMinimax(next, depth - 1, -Infinity, Infinity, nextIsMax, aiSide);

    // 若不是吃子且沒有改善盤面太多，微幅鼓勵主動進攻而非原地來回
    if (action.type === 'move' && !action.isCapture) {
      val -= 6;
    }
    if (action.type === 'endCombo') {
      val -= 30;
    }

    if (val > bestScore) {
      bestScore = val;
      bestAction = action;
    }
  }

  // 2. 評估翻牌動作，與「最佳明棋走法相對於現況的收益」比較
  const bestMoveGain = bestScore - currentEval;
  for (const flip of flipActions) {
    const flipScore = currentEval + scoreDarkFlipAction(state, flip, aiSide);
    // 若最佳明棋走法只是無意義來回（收益 < 25），翻牌往往更有價值
    const effectiveFlipScore = bestMoveGain < 25 ? flipScore + 18 : flipScore;
    if (effectiveFlipScore > bestScore) {
      bestScore = effectiveFlipScore;
      bestAction = flip;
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
