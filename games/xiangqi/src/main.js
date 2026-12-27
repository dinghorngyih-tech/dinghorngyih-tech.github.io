import { RED, BLACK, GAME_MODES, PLAY_TYPES, AI_LEVELS, oppositeColor } from './core/types.js';
import {
  createDarkState,
  cloneDarkState,
  getDarkLegalTargetsForPiece,
  applyDarkAction,
} from './core/darkChessEngine.js';
import {
  createXiangqiState,
  cloneXiangqiState,
  getXiangqiLegalTargets,
  applyXiangqiMove,
} from './core/xiangqiEngine.js';
import {
  evaluateDarkState,
  evaluateXiangqiBoard,
  chooseDarkAiAction,
  chooseXiangqiAiMove,
  scoreToRedWinRate,
  classifyMoveQuality,
} from './core/ai.js';
import { renderDarkChessSvg, renderXiangqiSvg } from './ui/boardSvg.js';
import { renderWinRateChart, buildNotationText } from './ui/reviewView.js';
import { launchFireworks, stopFireworks } from './ui/fireworks.js';
import { XiangqiCloudSync } from './store/cloudSync.js';

const FALLBACK_PUZZLES = [
  {
    id: 'pz-01',
    title: '雙車錯（經典殺法）',
    difficulty: '入門',
    side: 'red',
    goal: '紅先勝（2 步內絕殺）',
    hint: '先用底線車或二線車將軍逼將上移，再用另一隻車橫掃將殺。',
    fen: '4k4/9/9/9/9/9/9/4R4/9/3R1K3 w',
  },
];

// DOM
const tabDark = document.getElementById('tabDark');
const tabXiangqi = document.getElementById('tabXiangqi');
const tabPuzzle = document.getElementById('tabPuzzle');
const setupPanel = document.getElementById('setupPanel');
const setupSummaryText = document.getElementById('setupSummaryText');
const puzzlePanel = document.getElementById('puzzlePanel');
const puzzleListEl = document.getElementById('puzzleList');
const puzzleHintBtn = document.getElementById('puzzleHintBtn');
const puzzleHintBox = document.getElementById('puzzleHintBox');

const playTypeSelect = document.getElementById('playTypeSelect');
const aiLevelSelect = document.getElementById('aiLevelSelect');
const totalTimeSelect = document.getElementById('totalTimeSelect');
const stepTimeSelect = document.getElementById('stepTimeSelect');
const darkRulesRow = document.getElementById('darkRulesRow');
const ruleCannonDark = document.getElementById('ruleCannonDark');
const ruleDarkCapture = document.getElementById('ruleDarkCapture');
const ruleCombo = document.getElementById('ruleCombo');

const p0Box = document.getElementById('p0Box');
const p1Box = document.getElementById('p1Box');
const p0Label = document.getElementById('p0Label');
const p1Label = document.getElementById('p1Label');
const p0Timer = document.getElementById('p0Timer');
const p1Timer = document.getElementById('p1Timer');
const turnStatus = document.getElementById('turnStatus');
const extraStatus = document.getElementById('extraStatus');
const boardContainer = document.getElementById('boardContainer');

const undoBtn = document.getElementById('undoBtn');
const offerDrawBtn = document.getElementById('offerDrawBtn');
const endComboBtn = document.getElementById('endComboBtn');
const reviewToggleBtn = document.getElementById('reviewToggleBtn');
const newGameBtn = document.getElementById('newGameBtn');
const soundBtn = document.getElementById('soundBtn');
const statsSummary = document.getElementById('statsSummary');
const resetStatsBtn = document.getElementById('resetStatsBtn');

const reviewPanel = document.getElementById('reviewPanel');
const winRateChart = document.getElementById('winRateChart');
const copyNotationBtn = document.getElementById('copyNotationBtn');
const revFirstBtn = document.getElementById('revFirstBtn');
const revPrevBtn = document.getElementById('revPrevBtn');
const revPlayBtn = document.getElementById('revPlayBtn');
const revNextBtn = document.getElementById('revNextBtn');
const revLastBtn = document.getElementById('revLastBtn');
const revStepLabel = document.getElementById('revStepLabel');
const moveLogEl = document.getElementById('moveLog');

const syncDot = document.getElementById('syncDot');
const syncText = document.getElementById('syncText');
const slotSelect = document.getElementById('slotSelect');
const userLabel = document.getElementById('userLabel');
const syncNowBtn = document.getElementById('syncNowBtn');
const authBtn = document.getElementById('authBtn');

const modalBackdrop = document.getElementById('modalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const modalDesc = document.getElementById('modalDesc');
const modalBody = document.getElementById('modalBody');
const modalActions = document.getElementById('modalActions');

// App State
let currentMode = GAME_MODES.DARK_CHESS;
let gameState = null;
let selected = null;
let legalTargets = [];
let lastMove = null;
let historyRecords = []; // [{ stateSnapshot, notation, redWinRate, quality, lastMove }]
let reviewMode = false;
let reviewIndex = 0;
let reviewTimer = null;
let aiBusy = false;
let aiTimer = null;
let clockTimer = null;
let soundEnabled = true;
let audioCtx = null;

let puzzles = FALLBACK_PUZZLES;
let activePuzzle = FALLBACK_PUZZLES[0];
let stats = { totalGames: 0, wins: 0, losses: 0, draws: 0 };
let clocks = { p0Total: 600, p1Total: 600, stepLeft: 60 };

// ========================
// 音效
// ========================
function playSound(kind) {
  if (!soundEnabled) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = kind === 'win' ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(kind === 'capture' ? 280 : (kind === 'win' ? 587 : 190), now);
  osc.frequency.exponentialRampToValueAtTime(kind === 'win' ? 880 : 95, now + 0.08);
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.11);
}

// ========================
// 彈窗工具（純 textContent，無 innerHTML）
// ========================
function closeModal() {
  modalBackdrop.classList.remove('open');
  modalBody.replaceChildren();
  modalActions.replaceChildren();
}

function openModal({ title, desc, bodyNode = null, buttons = [] }) {
  modalTitle.textContent = title;
  modalDesc.textContent = desc;
  modalBody.replaceChildren(...(bodyNode ? [bodyNode] : []));
  modalActions.replaceChildren();
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.className = b.primary ? 'btn primary' : 'btn';
    btn.textContent = b.label;
    btn.onclick = () => {
      closeModal();
      b.onClick?.();
    };
    modalActions.appendChild(btn);
  }
  modalBackdrop.classList.add('open');
}

// ========================
// 雲端存檔整合
// ========================
const cloudSync = new XiangqiCloudSync({
  onLoadSave: (data) => {
    if (!data) {
      stats = { totalGames: 0, wins: 0, losses: 0, draws: 0 };
      renderStats();
      startNewGame(false);
      return;
    }
    if (data.stats) stats = { ...stats, ...data.stats };
    if (data.prefs) {
      if (data.prefs.playType) playTypeSelect.value = data.prefs.playType;
      if (data.prefs.aiLevel) aiLevelSelect.value = data.prefs.aiLevel;
      if (typeof data.prefs.sound === 'boolean') soundEnabled = data.prefs.sound;
      if (data.prefs.darkRules) {
        ruleCannonDark.checked = Boolean(data.prefs.darkRules.allowCannonJumpDark);
        ruleDarkCapture.checked = Boolean(data.prefs.darkRules.allowDarkCapture);
        ruleCombo.checked = Boolean(data.prefs.darkRules.allowComboCapture);
      }
    }
    soundBtn.textContent = soundEnabled ? '🔊 音效開' : '🔇 音效關';
    renderStats();
  },
  onStatusChange: ({ user, syncState, slotId }) => {
    slotSelect.value = slotId;
    syncDot.className = 'sync-dot';
    const textMap = {
      guest: '訪客模式（本機存檔）',
      syncing: '雲端同步中...',
      synced: '已同步雲端',
      offline: '離線中（已存本機）',
      error: '同步失敗（已存本機）',
    };
    if (syncState !== 'guest') syncDot.classList.add(syncState);
    syncText.textContent = textMap[syncState] || textMap.guest;

    if (user) {
      userLabel.classList.remove('hidden');
      userLabel.textContent = user.displayName || user.email || '已登入';
      syncNowBtn.classList.remove('hidden');
      authBtn.textContent = '登出';
      authBtn.classList.remove('primary');
    } else {
      userLabel.classList.add('hidden');
      syncNowBtn.classList.add('hidden');
      authBtn.textContent = 'Google 登入';
      authBtn.classList.add('primary');
    }
  },
  onShowModal: (evt) => {
    if (evt.type === 'guest_upload') {
      openModal({
        title: '發現本機訪客戰績',
        desc: '雲端此存檔格為空，是否將目前的本機戰績與設定上傳到雲端？',
        buttons: [
          { label: '暫不上傳', onClick: evt.onSkip },
          { label: '上傳雲端', primary: true, onClick: evt.onUpload },
        ],
      });
    } else if (evt.type === 'conflict') {
      const box = document.createElement('div');
      box.style.display = 'grid';
      box.style.gridTemplateColumns = '1fr 1fr';
      box.style.gap = '8px';
      box.style.fontSize = '0.78rem';

      const makeCol = (title, d) => {
        const div = document.createElement('div');
        div.style.padding = '8px';
        div.style.borderRadius = '8px';
        div.style.background = 'var(--btn-bg)';
        const h = document.createElement('strong');
        h.textContent = title;
        const p1 = document.createElement('div');
        p1.textContent = `總場次：${d?.stats?.totalGames || 0}（勝 ${d?.stats?.wins || 0}）`;
        const p2 = document.createElement('div');
        p2.textContent = `時間：${new Date(d?.updatedAt || Date.now()).toLocaleString('zh-TW', { hour12: false })}`;
        div.append(h, p1, p2);
        return div;
      };

      box.append(makeCol('📱 本機存檔', evt.localData), makeCol('☁️ 雲端存檔', evt.cloudData));

      openModal({
        title: '偵測到存檔衝突',
        desc: '本機與雲端資料都有更新，請選擇要保留哪一份：',
        bodyNode: box,
        buttons: [
          { label: '保留本機', onClick: evt.onChooseLocal },
          { label: '使用雲端', primary: true, onClick: evt.onChooseCloud },
        ],
      });
    }
  },
});

function renderStats() {
  statsSummary.textContent = `總場次：${stats.totalGames}｜勝：${stats.wins}｜敗：${stats.losses}｜和：${stats.draws}`;
}

// ========================
// 開局與遊戲流程
// ========================
function getDarkRulesFromUI() {
  return {
    allowCannonJumpDark: ruleCannonDark.checked,
    allowDarkCapture: ruleDarkCapture.checked,
    allowComboCapture: ruleCombo.checked,
  };
}

function recordSnapshot(state, notation, moveInfo, prevEvalRed) {
  const redEval = state.mode === 'dark'
    ? evaluateDarkState(state, state.sideColors[0] === RED ? 0 : 1)
    : evaluateXiangqiBoard(state, RED);
  const redWinRate = scoreToRedWinRate(redEval);

  let quality = null;
  if (historyRecords.length > 0 && prevEvalRed !== null) {
    const prevRate = historyRecords[historyRecords.length - 1].redWinRate;
    const isRedMove = state.mode === 'dark'
      ? state.sideColors[1 - state.turnSide] === RED
      : state.turnColor === BLACK; // 剛走完的是紅方
    const drop = isRedMove ? (prevRate - redWinRate) : (redWinRate - prevRate);
    quality = classifyMoveQuality(drop);
  }

  historyRecords.push({
    stateSnapshot: state.mode === 'dark' ? cloneDarkState(state) : cloneXiangqiState(state),
    notation,
    redWinRate,
    quality,
    lastMove: moveInfo,
  });
}

function startNewGame(saveAfter = true) {
  stopFireworks();
  if (aiTimer) clearTimeout(aiTimer);
  aiBusy = false;
  selected = null;
  legalTargets = [];
  lastMove = null;
  stopReviewAutoplay();
  reviewMode = false;
  reviewPanel.classList.add('hidden');
  puzzleHintBox.classList.add('hidden');

  if (currentMode === GAME_MODES.DARK_CHESS) {
    gameState = createDarkState(getDarkRulesFromUI());
  } else if (currentMode === GAME_MODES.PUZZLE) {
    gameState = createXiangqiState(activePuzzle.fen);
  } else {
    gameState = createXiangqiState();
  }

  historyRecords = [];
  recordSnapshot(gameState, '開局', null, null);
  resetTimers();
  renderAll();

  if (saveAfter) cloudSync.saveLocal(true, false);
}

function resetTimers() {
  if (clockTimer) clearInterval(clockTimer);
  const totalSec = Number(totalTimeSelect.value) || 600;
  const stepSec = Number(stepTimeSelect.value) || 60;
  clocks = { p0Total: totalSec, p1Total: totalSec, stepLeft: stepSec };
  updateTimerUI();

  if (playTypeSelect.value === PLAY_TYPES.PVP && currentMode !== GAME_MODES.PUZZLE) {
    clockTimer = setInterval(() => {
      if (isGameFinished() || reviewMode) return;
      const activeSide = getActiveSideIndex();
      if (activeSide === 0) clocks.p0Total = Math.max(0, clocks.p0Total - 1);
      else clocks.p1Total = Math.max(0, clocks.p1Total - 1);
      clocks.stepLeft = Math.max(0, clocks.stepLeft - 1);

      if (clocks.p0Total === 0 || clocks.p1Total === 0 || clocks.stepLeft === 0) {
        if (gameState.mode === 'dark') {
          gameState.winnerSide = 1 - activeSide;
          gameState.endReason = '超時判負';
        } else {
          gameState.winnerColor = oppositeColor(gameState.turnColor);
          gameState.endReason = '超時判負';
        }
        onGameEnded();
      }
      updateTimerUI();
    }, 1000);
  }
}

function fmtSec(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function updateTimerUI() {
  if (playTypeSelect.value === PLAY_TYPES.PVE || currentMode === GAME_MODES.PUZZLE) {
    p0Timer.textContent = '不限時';
    p1Timer.textContent = aiLevelSelect.options[aiLevelSelect.selectedIndex].text;
    return;
  }
  p0Timer.textContent = `${fmtSec(clocks.p0Total)} (${clocks.stepLeft}s)`;
  p1Timer.textContent = `${fmtSec(clocks.p1Total)} (${clocks.stepLeft}s)`;
}

function getActiveSideIndex() {
  if (!gameState) return 0;
  if (gameState.mode === 'dark') return gameState.turnSide;
  return gameState.turnColor === RED ? 0 : 1;
}

function isGameFinished() {
  if (!gameState) return true;
  return gameState.mode === 'dark' ? gameState.winnerSide !== null : gameState.winnerColor !== null;
}

function isAiTurn() {
  if (isGameFinished() || reviewMode) return false;
  if (currentMode !== GAME_MODES.PUZZLE && playTypeSelect.value !== PLAY_TYPES.PVE) return false;
  return getActiveSideIndex() === 1;
}

function onCellTap(r, c) {
  if (reviewMode || aiBusy || isGameFinished() || isAiTurn()) return;

  if (gameState.mode === 'dark') {
    handleDarkTap(r, c);
  } else {
    handleXiangqiTap(r, c);
  }
}

function handleDarkTap(r, c) {
  const piece = gameState.board[r][c];

  // 連吃狀態中
  if (gameState.comboFrom) {
    const target = legalTargets.find((t) => t.r === r && t.c === c);
    if (target) {
      executeDarkAction({ type: 'move', from: gameState.comboFrom, to: { r, c }, isCapture: true });
    }
    return;
  }

  // 若點到合法步（移動或吃子）
  const legal = legalTargets.find((t) => t.r === r && t.c === c);
  if (selected && legal) {
    executeDarkAction({ type: 'move', from: selected, to: { r, c }, isCapture: legal.kind === 'capture' });
    return;
  }

  // 點選未翻開的暗棋 -> 直接翻開
  if (piece && !piece.revealed) {
    executeDarkAction({ type: 'flip', r, c });
    return;
  }

  // 點選己方明棋 -> 選取並高亮合法步
  const activeColor = gameState.sideColors[gameState.turnSide];
  if (piece && piece.revealed && (!activeColor || piece.color === activeColor)) {
    selected = { r, c };
    legalTargets = getDarkLegalTargetsForPiece(gameState, r, c);
    renderAll();
  } else {
    selected = null;
    legalTargets = [];
    renderAll();
  }
}

function handleXiangqiTap(r, c) {
  const legal = legalTargets.find((t) => t.r === r && t.c === c);
  if (selected && legal) {
    executeXiangqiMove({ from: selected, to: { r, c } });
    return;
  }

  const piece = gameState.board[r][c];
  if (piece && piece.color === gameState.turnColor) {
    selected = { r, c };
    legalTargets = getXiangqiLegalTargets(gameState, r, c);
  } else {
    selected = null;
    legalTargets = [];
  }
  renderAll();
}

function executeDarkAction(action) {
  const prevEval = historyRecords[historyRecords.length - 1]?.redWinRate ?? 50;
  const { state: next, note } = applyDarkAction(gameState, action);
  gameState = next;

  selected = next.comboFrom ? { ...next.comboFrom } : null;
  legalTargets = next.comboFrom
    ? getDarkLegalTargetsForPiece(next, next.comboFrom.r, next.comboFrom.c).filter((t) => t.kind === 'capture')
    : [];
  lastMove = action.type === 'flip' ? { r: action.r, c: action.c } : { from: action.from, to: action.to };
  clocks.stepLeft = Number(stepTimeSelect.value) || 60;

  playSound(action.isCapture ? 'capture' : 'move');
  recordSnapshot(gameState, note, lastMove, prevEval);

  if (isGameFinished()) onGameEnded();
  renderAll();

  if (!isGameFinished() && isAiTurn()) scheduleAiMove();
}

function executeXiangqiMove(move) {
  const prevEval = historyRecords[historyRecords.length - 1]?.redWinRate ?? 50;
  const targetWasPiece = Boolean(gameState.board[move.to.r][move.to.c]);
  const { state: next, notation } = applyXiangqiMove(gameState, move);
  gameState = next;

  selected = null;
  legalTargets = [];
  lastMove = { from: move.from, to: move.to };
  clocks.stepLeft = Number(stepTimeSelect.value) || 60;

  playSound(targetWasPiece ? 'capture' : 'move');
  recordSnapshot(gameState, notation, lastMove, prevEval);

  if (isGameFinished()) onGameEnded();
  renderAll();

  if (!isGameFinished() && isAiTurn()) scheduleAiMove();
}

function scheduleAiMove() {
  if (aiTimer) clearTimeout(aiTimer);
  aiBusy = true;
  renderAll();

  aiTimer = setTimeout(() => {
    aiBusy = false;
    if (isGameFinished()) return;
    if (gameState.mode === 'dark') {
      const act = chooseDarkAiAction(gameState, aiLevelSelect.value);
      if (act) executeDarkAction(act);
    } else {
      const mv = chooseXiangqiAiMove(gameState, aiLevelSelect.value);
      if (mv) executeXiangqiMove(mv);
    }
  }, 360);
}

function onGameEnded() {
  playSound('win');
  const isDraw = gameState.mode === 'dark'
    ? gameState.winnerSide === 'draw'
    : gameState.winnerColor === 'draw';
  if (!isDraw) {
    launchFireworks();
  }
  stats.totalGames += 1;
  if (gameState.mode === 'dark') {
    if (gameState.winnerSide === 'draw') stats.draws += 1;
    else if (gameState.winnerSide === 0) stats.wins += 1;
    else stats.losses += 1;
  } else {
    if (gameState.winnerColor === 'draw') stats.draws += 1;
    else if (gameState.winnerColor === RED) stats.wins += 1;
    else stats.losses += 1;
  }
  renderStats();
  cloudSync.saveLocal(true, true);
}

// ========================
// 悔棋（單人直接悔棋；雙人互動式悔棋請求）
// ========================
function performUndo(steps) {
  if (historyRecords.length <= 1) return;
  const targetLen = Math.max(1, historyRecords.length - steps);
  historyRecords = historyRecords.slice(0, targetLen);
  const snap = historyRecords[historyRecords.length - 1];
  gameState = snap.stateSnapshot.mode === 'dark'
    ? cloneDarkState(snap.stateSnapshot)
    : cloneXiangqiState(snap.stateSnapshot);
  lastMove = snap.lastMove;
  selected = null;
  legalTargets = [];
  renderAll();
}

undoBtn.addEventListener('click', () => {
  if (aiBusy || reviewMode || historyRecords.length <= 1) return;
  if (playTypeSelect.value === PLAY_TYPES.PVP && currentMode !== GAME_MODES.PUZZLE) {
    openModal({
      title: '互動式悔棋請求',
      desc: '對手請求悔棋一步，請問是否同意讓對方收回上一手？',
      buttons: [
        { label: '拒絕請求', onClick: () => {} },
        { label: '同意悔棋', primary: true, onClick: () => performUndo(1) },
      ],
    });
  } else {
    const steps = getActiveSideIndex() === 0 && historyRecords.length >= 3 ? 2 : 1;
    performUndo(steps);
  }
});

endComboBtn.addEventListener('click', () => {
  if (gameState?.mode === 'dark' && gameState.comboFrom && !aiBusy) {
    executeDarkAction({ type: 'endCombo' });
  }
});

function acceptDrawAgreement(reason = '雙方協議和局') {
  if (isGameFinished()) return;
  if (gameState.mode === 'dark') {
    gameState.winnerSide = 'draw';
    gameState.endReason = reason;
  } else {
    gameState.winnerColor = 'draw';
    gameState.endReason = reason;
  }
  selected = null;
  legalTargets = [];
  onGameEnded();
  renderAll();
}

offerDrawBtn.addEventListener('click', () => {
  if (aiBusy || reviewMode || isGameFinished() || currentMode === GAME_MODES.PUZZLE) return;

  if (playTypeSelect.value === PLAY_TYPES.PVP) {
    openModal({
      title: '互動式提和請求',
      desc: '目前行棋方提出和局（認和）請求，對手是否同意和棋？',
      buttons: [
        { label: '拒絕繼續', onClick: () => {} },
        { label: '同意和局', primary: true, onClick: () => acceptDrawAgreement('雙方協議和局') },
      ],
    });
    return;
  }

  // 單人 AI 模式：依盤面評估決定是否接受提和
  const aiScore = gameState.mode === 'dark'
    ? evaluateDarkState(gameState, 1, true)
    : evaluateXiangqiBoard(gameState, BLACK);
  const longStall = gameState.mode === 'dark' && gameState.noProgressMoves >= 12;

  if (aiScore <= 120 || longStall) {
    acceptDrawAgreement('AI 同意和局');
  } else {
    openModal({
      title: 'AI 拒絕提和',
      desc: 'AI 評估目前盤面仍有優勢，暫時不同意和局，請繼續對戰！',
      buttons: [{ label: '繼續對戰', primary: true, onClick: () => {} }],
    });
  }
});

// ========================
// 覆盤分析
// ========================
function stopReviewAutoplay() {
  if (reviewTimer) {
    clearInterval(reviewTimer);
    reviewTimer = null;
  }
  revPlayBtn.textContent = '▶ 播放';
}

function renderReview() {
  if (!reviewMode) return;
  const rec = historyRecords[reviewIndex] || historyRecords[0];
  revStepLabel.textContent = `${reviewIndex} / ${Math.max(0, historyRecords.length - 1)}`;

  renderWinRateChart(winRateChart, historyRecords, reviewIndex, (idx) => {
    stopReviewAutoplay();
    reviewIndex = idx;
    renderAll();
  });

  moveLogEl.replaceChildren();
  historyRecords.forEach((item, idx) => {
    const chip = document.createElement('button');
    chip.className = idx === reviewIndex ? 'move-chip active' : 'move-chip';
    const label = idx === 0 ? '開局' : `${idx}. ${item.notation}`;
    chip.textContent = item.quality ? `${label} ${item.quality.tag}` : label;
    chip.onclick = () => {
      stopReviewAutoplay();
      reviewIndex = idx;
      renderAll();
    };
    moveLogEl.appendChild(chip);
  });
}

reviewToggleBtn.addEventListener('click', () => {
  reviewMode = !reviewMode;
  stopReviewAutoplay();
  if (reviewMode) {
    reviewIndex = historyRecords.length - 1;
    reviewPanel.classList.remove('hidden');
  } else {
    reviewPanel.classList.add('hidden');
  }
  renderAll();
});

revFirstBtn.addEventListener('click', () => { stopReviewAutoplay(); reviewIndex = 0; renderAll(); });
revPrevBtn.addEventListener('click', () => { stopReviewAutoplay(); reviewIndex = Math.max(0, reviewIndex - 1); renderAll(); });
revNextBtn.addEventListener('click', () => { stopReviewAutoplay(); reviewIndex = Math.min(historyRecords.length - 1, reviewIndex + 1); renderAll(); });
revLastBtn.addEventListener('click', () => { stopReviewAutoplay(); reviewIndex = historyRecords.length - 1; renderAll(); });

revPlayBtn.addEventListener('click', () => {
  if (reviewTimer) {
    stopReviewAutoplay();
    return;
  }
  if (reviewIndex >= historyRecords.length - 1) reviewIndex = 0;
  revPlayBtn.textContent = '⏸ 暫停';
  reviewTimer = setInterval(() => {
    if (reviewIndex >= historyRecords.length - 1) {
      stopReviewAutoplay();
      return;
    }
    reviewIndex += 1;
    renderAll();
  }, 850);
});

copyNotationBtn.addEventListener('click', async () => {
  const txt = buildNotationText(gameState.mode, historyRecords);
  try {
    await navigator.clipboard.writeText(txt);
    copyNotationBtn.textContent = '✅ 已複製';
    setTimeout(() => { copyNotationBtn.textContent = '📋 一鍵複製棋譜'; }, 1500);
  } catch (_) {}
});

// ========================
// 畫面渲染
// ========================
function updateSetupSummary() {
  const isPvp = playTypeSelect.value === PLAY_TYPES.PVP;
  const modeTxt = isPvp ? '雙人模擬' : '單人 AI';
  const detailTxt = isPvp
    ? `${Math.round((Number(totalTimeSelect.value) || 600) / 60)}分 / ${stepTimeSelect.value}秒`
    : aiLevelSelect.options[aiLevelSelect.selectedIndex].text;
  setupSummaryText.textContent = `⚙️ 對戰設定：${modeTxt}・${detailTxt}`;
}

function renderAll() {
  updateSetupSummary();
  const displayRecord = reviewMode ? historyRecords[reviewIndex] : null;
  const viewState = displayRecord ? displayRecord.stateSnapshot : gameState;
  const viewLastMove = displayRecord ? displayRecord.lastMove : lastMove;

  if (viewState.mode === 'dark') {
    const c0 = viewState.sideColors[0] === RED ? '🔴 ' : (viewState.sideColors[0] === BLACK ? '⚫ ' : '');
    const c1 = viewState.sideColors[1] === RED ? '🔴 ' : (viewState.sideColors[1] === BLACK ? '⚫ ' : '');
    p0Label.textContent = `${c0}玩家1`;
    p1Label.textContent = `${c1}${playTypeSelect.value === PLAY_TYPES.PVE ? 'AI' : '玩家2'}`;
    endComboBtn.classList.toggle('hidden', !viewState.comboFrom || reviewMode);
  } else {
    p0Label.textContent = '🔴 紅方';
    p1Label.textContent = (currentMode === GAME_MODES.PUZZLE || playTypeSelect.value === PLAY_TYPES.PVE) ? '⚫ AI' : '⚫ 黑方';
    endComboBtn.classList.add('hidden');
  }

  const activeSide = viewState.mode === 'dark' ? viewState.turnSide : (viewState.turnColor === RED ? 0 : 1);
  p0Box.classList.toggle('active', activeSide === 0 && !isGameFinished());
  p1Box.classList.toggle('active', activeSide === 1 && !isGameFinished());

  if (reviewMode) {
    turnStatus.textContent = `覆盤檢視中（第 ${reviewIndex} 步）`;
  } else if (isGameFinished()) {
    if (viewState.mode === 'dark') {
      turnStatus.textContent = viewState.winnerSide === 'draw' ? '🤝 和局' : `🏆 ${viewState.winnerSide === 0 ? p0Label.textContent : p1Label.textContent} 獲勝！`;
    } else {
      turnStatus.textContent = viewState.winnerColor === 'draw' ? '🤝 和局' : `🏆 ${viewState.winnerColor === RED ? '紅方' : '黑方'} 獲勝！`;
    }
    extraStatus.textContent = viewState.endReason || '';
  } else if (aiBusy) {
    turnStatus.textContent = '🤖 AI 思考中...';
    extraStatus.textContent = `第 ${historyRecords.length - 1} 步`;
  } else {
    const checkWarn = viewState.mode === 'xiangqi' && viewState.inCheck ? ' ⚠️ 將軍！' : '';
    const comboWarn = viewState.mode === 'dark' && viewState.comboFrom ? ' ⚡ 連吃中' : '';
    turnStatus.textContent = `${activeSide === 0 ? p0Label.textContent : p1Label.textContent} 回合${checkWarn}${comboWarn}`;
    extraStatus.textContent = viewState.mode === 'dark'
      ? `第 ${historyRecords.length - 1} 步（無進展 ${viewState.noProgressMoves}/50）`
      : `第 ${historyRecords.length - 1} 步`;
  }

  undoBtn.disabled = aiBusy || reviewMode || historyRecords.length <= 1;
  offerDrawBtn.disabled = aiBusy || reviewMode || isGameFinished() || currentMode === GAME_MODES.PUZZLE;

  if (viewState.mode === 'dark') {
    renderDarkChessSvg(boardContainer, viewState, {
      selected: reviewMode ? null : selected,
      legalTargets: reviewMode ? [] : legalTargets,
      lastMove: viewLastMove,
    }, onCellTap);
  } else {
    renderXiangqiSvg(boardContainer, viewState, {
      selected: reviewMode ? null : selected,
      legalTargets: reviewMode ? [] : legalTargets,
      lastMove: viewLastMove,
    }, onCellTap);
  }

  if (reviewMode) renderReview();
}

// ========================
// 大廳切換與殘局載入
// ========================
function switchMode(mode) {
  currentMode = mode;
  tabDark.classList.toggle('active', mode === GAME_MODES.DARK_CHESS);
  tabXiangqi.classList.toggle('active', mode === GAME_MODES.XIANGQI);
  tabPuzzle.classList.toggle('active', mode === GAME_MODES.PUZZLE);

  setupPanel.classList.toggle('hidden', mode === GAME_MODES.PUZZLE);
  puzzlePanel.classList.toggle('hidden', mode !== GAME_MODES.PUZZLE);
  darkRulesRow.classList.toggle('hidden', mode !== GAME_MODES.DARK_CHESS);

  startNewGame(false);
}

function renderPuzzles() {
  puzzleListEl.replaceChildren();
  for (const pz of puzzles) {
    const row = document.createElement('div');
    row.className = 'puzzle-item';
    const info = document.createElement('div');
    const title = document.createElement('div');
    title.style.fontWeight = '700';
    title.style.fontSize = '0.84rem';
    title.textContent = `${pz.title}（${pz.difficulty}）`;
    const sub = document.createElement('div');
    sub.style.fontSize = '0.74rem';
    sub.style.color = 'var(--text-sub)';
    sub.textContent = pz.goal;
    info.append(title, sub);

    const btn = document.createElement('button');
    btn.className = activePuzzle.id === pz.id ? 'btn primary' : 'btn';
    btn.textContent = activePuzzle.id === pz.id ? '挑戰中' : '開始';
    btn.onclick = () => {
      activePuzzle = pz;
      renderPuzzles();
      startNewGame(false);
    };
    row.append(info, btn);
    puzzleListEl.appendChild(row);
  }
}

async function loadPuzzles() {
  try {
    const res = await fetch('./src/data/puzzles.json');
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list) && list.length > 0) {
        puzzles = list;
        activePuzzle = list[0];
      }
    }
  } catch (_) {}
  renderPuzzles();
}

// Listeners
tabDark.addEventListener('click', () => switchMode(GAME_MODES.DARK_CHESS));
tabXiangqi.addEventListener('click', () => switchMode(GAME_MODES.XIANGQI));
tabPuzzle.addEventListener('click', () => switchMode(GAME_MODES.PUZZLE));

puzzleHintBtn.addEventListener('click', () => {
  puzzleHintBox.textContent = `💡 提示：${activePuzzle.hint}`;
  puzzleHintBox.classList.toggle('hidden');
});

[playTypeSelect, aiLevelSelect, totalTimeSelect, stepTimeSelect, ruleCannonDark, ruleDarkCapture, ruleCombo].forEach((el) => {
  el.addEventListener('change', () => startNewGame(true));
});

newGameBtn.addEventListener('click', () => startNewGame(false));
soundBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? '🔊 音效開' : '🔇 音效關';
  cloudSync.saveLocal(true, false);
});

resetStatsBtn.addEventListener('click', () => {
  stats = { totalGames: 0, wins: 0, losses: 0, draws: 0 };
  renderStats();
  cloudSync.saveLocal(true, true);
});

authBtn.addEventListener('click', () => cloudSync.toggleAuth());
syncNowBtn.addEventListener('click', () => cloudSync.syncWithCloud());
slotSelect.addEventListener('change', () => cloudSync.switchSlot(slotSelect.value));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') cloudSync.flushSync();
});

// Init
loadPuzzles();
cloudSync.init(() => ({
  stats,
  prefs: {
    playType: playTypeSelect.value,
    aiLevel: aiLevelSelect.value,
    sound: soundEnabled,
    darkRules: getDarkRulesFromUI(),
  },
  activeMatch: {
    mode: currentMode,
    movesCount: Math.max(0, historyRecords.length - 1),
  },
}));
if (!gameState) startNewGame(false);
