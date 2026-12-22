import { VARIANT_LABELS } from './types/sudoku.js';
import { gameStore } from './store/gameStore.js';
import { BoardView } from './ui/boardView.js';
import { VariantOverlay } from './ui/variantOverlay.js';
import { SidePanel } from './ui/sidePanel.js';
import {
  openShortcutsModal,
  openGuideModal,
  openVictoryModal,
  openPuzzleCodeModal,
  openCloudAuthModal,
  openGuestUploadModal,
  openSyncConflictModal,
} from './ui/modals.js';
import { cloudSync } from './store/cloudSync.js';
import { encodePuzzleToHash, decodePuzzleFromHash } from './utils/shareLink.js';

function createPuzzleWorker() {
  return new Worker(new URL('./workers/puzzleWorker.js', import.meta.url), {
    type: 'module',
  });
}

let worker = createPuzzleWorker();
let currentRequestId = 0;
let slowTimerId = null;
let lastRequestParams = { mode: 'classic', difficulty: 'medium' };

function requestNewPuzzle(mode, difficulty, seed = undefined) {
  if (window.location.hash.startsWith('#p=')) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
  lastRequestParams = { mode, difficulty, seed };
  currentRequestId += 1;
  const reqId = currentRequestId;

  const retryBtn = document.getElementById('btn-retry-generate');
  retryBtn?.classList.add('hidden');
  if (slowTimerId !== null) {
    clearTimeout(slowTimerId);
    slowTimerId = null;
  }

  gameStore.setGenerating(true);

  slowTimerId = setTimeout(() => {
    if (gameStore.isGenerating && currentRequestId === reqId) {
      retryBtn?.classList.remove('hidden');
    }
  }, 2000);

  const onMessage = (event) => {
    const data = event.data;
    if (data.requestId !== reqId) return;
    worker.removeEventListener('message', onMessage);

    if (slowTimerId !== null) {
      clearTimeout(slowTimerId);
      slowTimerId = null;
    }
    retryBtn?.classList.add('hidden');
    gameStore.setGenerating(false);

    if (data.ok && data.puzzle) {
      gameStore.loadPuzzle(data.puzzle);
    } else {
      gameStore.statusMessage = `題目生成失敗：${data.error || '未知錯誤'}`;
      gameStore.notify();
    }
  };

  worker.addEventListener('message', onMessage);
  worker.postMessage({
    requestId: reqId,
    type: 'GENERATE_PUZZLE',
    mode,
    difficulty,
    seed,
  });
}

function retryPuzzleGeneration() {
  worker.terminate();
  worker = createPuzzleWorker();
  requestNewPuzzle(lastRequestParams.mode, lastRequestParams.difficulty, lastRequestParams.seed);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function bootstrap() {
  const gridEl = document.getElementById('sudoku-grid');
  const overlayEl = /** @type {SVGSVGElement | null} */ (document.getElementById('variant-overlay'));
  const selectionInfoEl = document.getElementById('selection-info');
  const keypadContainer = document.getElementById('keypad-container');
  const helperContainer = document.getElementById('variant-helper-panel');
  const modeHintEl = document.getElementById('active-mode-hint');

  if (!gridEl || !overlayEl || !selectionInfoEl || !keypadContainer || !helperContainer || !modeHintEl) {
    return;
  }

  const boardView = new BoardView(gridEl, selectionInfoEl);
  const variantOverlay = new VariantOverlay(overlayEl);
  const sidePanel = new SidePanel(keypadContainer, helperContainer, modeHintEl);

  const modeSelect = /** @type {HTMLSelectElement} */ (document.getElementById('mode-select'));
  const diffSelect = /** @type {HTMLSelectElement} */ (document.getElementById('difficulty-select'));
  const variantBadge = document.getElementById('variant-badge');
  const timerDisplay = document.getElementById('timer-display');
  const timerDot = document.getElementById('timer-dot');
  const pauseOverlay = document.getElementById('pause-overlay');
  const loadingOverlay = document.getElementById('loading-overlay');
  const statusMsgEl = document.getElementById('status-message');
  const btnPause = document.getElementById('btn-pause');
  const brandHeader = document.getElementById('brand-header');
  const puzzleCodeLabel = document.getElementById('puzzle-code-label');

  let lastPuzzleRef = null;
  let lastVictoryRef = null;

  gameStore.subscribe((store) => {
    boardView.render();
    sidePanel.render();

    if (store.puzzle !== lastPuzzleRef || store.puzzle?.mode === 'arrow') {
      variantOverlay.render();
      lastPuzzleRef = store.puzzle;
    }

    if (store.isSolved && store.victorySummary && store.victorySummary !== lastVictoryRef) {
      lastVictoryRef = store.victorySummary;
      const challengeUrl = store.puzzle
        ? `${window.location.origin}${window.location.pathname}#p=${encodePuzzleToHash(store.puzzle)}`
        : 'https://dinghorngyih-tech.github.io/sudoku-pro/';

      openVictoryModal(store.victorySummary, {
        challengeUrl,
        onNextSameMode: () => requestNewPuzzle(modeSelect.value, diffSelect.value),
        onSwitchVariant: () => {
          const order = ['classic', 'killer', 'arrow'];
          const nextMode = order[(order.indexOf(modeSelect.value) + 1) % order.length];
          modeSelect.value = nextMode;
          requestNewPuzzle(nextMode, diffSelect.value);
        },
      });
    }

    if (brandHeader) {
      brandHeader.classList.toggle('hidden', Boolean(store.puzzle && !store.isGenerating));
    }
    if (variantBadge && store.puzzle) {
      variantBadge.textContent = VARIANT_LABELS[store.puzzle.mode];
    }
    if (puzzleCodeLabel && store.puzzle) {
      puzzleCodeLabel.textContent = store.puzzle.code || '自訂盤面';
    }
    if (timerDisplay) {
      timerDisplay.textContent = formatTime(store.elapsedSeconds);
    }
    if (timerDot) {
      timerDot.classList.toggle('bg-emerald-400', !store.isPaused && !store.isSolved);
      timerDot.classList.toggle('animate-pulse', !store.isPaused && !store.isSolved);
      timerDot.classList.toggle('bg-amber-400', store.isPaused);
    }
    if (pauseOverlay) {
      pauseOverlay.classList.toggle('hidden', !store.isPaused);
    }
    if (loadingOverlay) {
      loadingOverlay.classList.toggle('hidden', !store.isGenerating);
    }
    if (btnPause) {
      btnPause.textContent = store.isPaused ? '繼續' : '暫停';
    }
    if (statusMsgEl) {
      statusMsgEl.textContent = store.statusMessage;
    }
  });

  // 計時器獨立訂閱：每秒只更新時間文字，不再重繪棋盤與數字鍵盤，徹底消除閃爍
  gameStore.subscribeTimer((store) => {
    if (timerDisplay) {
      timerDisplay.textContent = formatTime(store.elapsedSeconds);
    }
  });

  // 頂部控制按鈕
  document.getElementById('btn-new-game')?.addEventListener('click', () => {
    requestNewPuzzle(modeSelect.value, diffSelect.value);
  });

  modeSelect?.addEventListener('change', () => {
    requestNewPuzzle(modeSelect.value, diffSelect.value);
  });

  diffSelect?.addEventListener('change', () => {
    requestNewPuzzle(modeSelect.value, diffSelect.value);
  });

  btnPause?.addEventListener('click', () => gameStore.togglePause());
  document.getElementById('btn-resume')?.addEventListener('click', () => gameStore.togglePause());
  document.getElementById('btn-shortcuts')?.addEventListener('click', openShortcutsModal);
  document.getElementById('btn-guide')?.addEventListener('click', openGuideModal);
  document.getElementById('btn-retry-generate')?.addEventListener('click', retryPuzzleGeneration);

  const btnShare = document.getElementById('btn-share');
  btnShare?.addEventListener('click', async () => {
    if (!gameStore.puzzle) return;
    const encoded = encodePuzzleToHash(gameStore.puzzle);
    const nextHash = `#p=${encoded}`;
    history.replaceState(null, '', nextHash);
    const shareUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${nextHash}`;

    try {
      await navigator.clipboard.writeText(shareUrl);
      gameStore.statusMessage = '已複製分享連結！朋友打開即可挑戰同一題';
    } catch {
      gameStore.statusMessage = '網址列已更新為本題分享連結，可直接複製網址分享';
    }
    gameStore.notify(false);

    const origHtml = btnShare.innerHTML;
    btnShare.textContent = '已複製！';
    setTimeout(() => {
      btnShare.innerHTML = origHtml;
    }, 1800);
  });

  // 輸入模式按鈕
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-input-mode');
      if (m === 'normal' || m === 'corner' || m === 'center' || m === 'color') {
        gameStore.setInputMode(m);
      }
    });
  });

  // 操作按鈕
  document.getElementById('btn-undo')?.addEventListener('click', () => gameStore.undo());
  document.getElementById('btn-redo')?.addEventListener('click', () => gameStore.redo());
  document.getElementById('btn-clear')?.addEventListener('click', () => gameStore.clearSelected());
  document.getElementById('btn-check')?.addEventListener('click', () => gameStore.checkBoard());
  document.getElementById('btn-restart-puzzle')?.addEventListener('click', () => gameStore.restartCurrentPuzzle());
  document.getElementById('btn-puzzle-code')?.addEventListener('click', () => {
    const currentCode = gameStore.puzzle?.code || '';
    openPuzzleCodeModal(currentCode, (parsed) => {
      modeSelect.value = parsed.mode;
      diffSelect.value = parsed.difficulty;
      requestNewPuzzle(parsed.mode, parsed.difficulty, parsed.seed);
    });
  });

  // 雲端帳號登入與跨裝置同步狀態列
  const cloudAuthLabel = document.getElementById('cloud-auth-label');
  cloudSync.subscribeStatus((sync) => {
    if (!cloudAuthLabel) return;
    if (!sync.user) {
      cloudAuthLabel.textContent = sync.syncStatus === 'offline' ? '☁️ 離線模式' : '☁️ 登入同步';
      return;
    }
    const name = sync.user.displayName ? sync.user.displayName.split(' ')[0] : '已登入';
    const icon = sync.syncStatus === 'syncing' ? '🔄' : sync.syncStatus === 'error' ? '⚠️' : '✅';
    cloudAuthLabel.textContent = `${icon} ${name}`;
  });

  cloudSync.setUiHandlers({
    onGuestUploadPrompt: (ctx) => openGuestUploadModal(ctx),
    onConflict: (ctx) => openSyncConflictModal(ctx),
  });

  document.getElementById('btn-cloud-auth')?.addEventListener('click', () => {
    openCloudAuthModal(cloudSync, {
      onSignIn: () => cloudSync.signInWithGoogle(),
      onSyncNow: () => cloudSync.pushLocalToCloud(),
      onSignOut: () => cloudSync.signOut(),
    });
  });

  // 背景初始化 Firebase Auth 與雲端同步（不阻塞訪客試玩）
  cloudSync.init();

  // 全鍵盤導航與自訂快捷鍵
  window.addEventListener('keydown', (e) => {
    // 彈窗開啟時停用棋盤快捷鍵
    if (document.getElementById('modal-root')?.innerHTML.trim()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;

    const isMod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (isMod && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) {
        gameStore.redo();
      } else {
        gameStore.undo();
      }
      return;
    }

    if (isMod && key === 'y') {
      e.preventDefault();
      gameStore.redo();
      return;
    }

    // 方向鍵與 WASD 移動
    if (e.key === 'ArrowUp' || (key === 'w' && !isMod)) {
      e.preventDefault();
      gameStore.moveSelection(-1, 0, e.shiftKey);
      return;
    }
    if (e.key === 'ArrowDown' || (key === 's' && !isMod)) {
      e.preventDefault();
      gameStore.moveSelection(1, 0, e.shiftKey);
      return;
    }
    if (e.key === 'ArrowLeft' || (key === 'a' && !isMod)) {
      e.preventDefault();
      gameStore.moveSelection(0, -1, e.shiftKey);
      return;
    }
    if (e.key === 'ArrowRight' || (key === 'd' && !isMod)) {
      e.preventDefault();
      gameStore.moveSelection(0, 1, e.shiftKey);
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      gameStore.clearSelected();
      return;
    }

    const s = gameStore.shortcuts;
    if (key === s.modeNormal) {
      gameStore.setInputMode('normal');
      return;
    }
    if (key === s.modeCorner) {
      gameStore.setInputMode('corner');
      return;
    }
    if (key === s.modeCenter) {
      gameStore.setInputMode('center');
      return;
    }
    if (key === s.modeColor) {
      gameStore.setInputMode('color');
      return;
    }

    // 臨時修飾鍵輸入：Shift+數字 -> 角落筆記；Alt/Ctrl+數字 -> 中央筆記
    const codeMatch = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
    const digit = codeMatch ? Number(codeMatch[1]) : (/^[1-9]$/.test(e.key) ? Number(e.key) : null);

    if (digit !== null && !e.metaKey) {
      if (e.shiftKey && !e.altKey && !e.ctrlKey) {
        e.preventDefault();
        gameStore.inputDigit(digit, 'corner');
        return;
      }
      if (e.altKey || e.ctrlKey) {
        e.preventDefault();
        gameStore.inputDigit(digit, 'center');
        return;
      }
    }

    if (gameStore.inputMode === 'color') {
      if (key === s.color1) return gameStore.applyColor('c1');
      if (key === s.color2) return gameStore.applyColor('c2');
      if (key === s.color3) return gameStore.applyColor('c3');
      if (key === s.color4) return gameStore.applyColor('c4');
      if (key === s.color5) return gameStore.applyColor('c5');
      if (key === s.color6) return gameStore.applyColor('c6');
      if (key === s.colorClear) return gameStore.applyColor(null);
    }

    if (digit !== null && !isMod && !e.altKey) {
      e.preventDefault();
      gameStore.inputDigit(digit);
    }
  });

  // 關閉分頁或切換分頁時即時存檔計時器與盤面
  window.addEventListener('beforeunload', () => gameStore.saveProgress());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      gameStore.saveProgress();
    }
  });

  // 每秒計時
  setInterval(() => gameStore.tickTimer(), 1000);

  // 1. 優先檢查 URL Hash 是否有分享題目 (#p=...)
  const sharedPuzzle = decodePuzzleFromHash(window.location.hash);
  if (sharedPuzzle) {
    gameStore.loadPuzzle(sharedPuzzle);
    gameStore.statusMessage = '已載入分享題目，開始挑戰！';
    gameStore.notify(true);
    modeSelect.value = sharedPuzzle.mode;
    diffSelect.value = sharedPuzzle.difficulty;
  } else if (gameStore.restoreProgress() && gameStore.puzzle) {
    // 2. 否則還原上次解題進度
    modeSelect.value = gameStore.puzzle.mode;
    diffSelect.value = gameStore.puzzle.difficulty;
  } else {
    // 3. 若皆無則生成新題
    requestNewPuzzle(modeSelect.value, diffSelect.value);
  }
}

bootstrap();
