import { DEFAULT_SHORTCUTS } from '../types/sudoku.js';

const SHORTCUTS_STORAGE_KEY = 'sudokupad_pro_shortcuts_v1';
const PROGRESS_STORAGE_KEY = 'sudokupad_pro_progress_v1';
const STATS_STORAGE_KEY = 'sudokupad_pro_stats_v1';

/**
 * 依模式與難度取得 S 級目標標準秒數
 * @param {import('../types/sudoku.js').GameMode} mode
 * @param {import('../types/sudoku.js').Difficulty} difficulty
 * @returns {number}
 */
export function getTargetSeconds(mode, difficulty) {
  if (mode === 'killer' || mode === 'arrow') {
    return 1200; // 20 分鐘
  }
  const classicMap = {
    easy: 180,   // 3 分鐘
    medium: 360, // 6 分鐘
    hard: 720,   // 12 分鐘
    master: 1200 // 20 分鐘
  };
  return classicMap[difficulty] ?? 600;
}

/**
 * 計算重度玩家邏輯效率評級 (S / A / B)
 * @param {{ mode: import('../types/sudoku.js').GameMode, difficulty: import('../types/sudoku.js').Difficulty, elapsedSeconds: number, checkCount: number }} params
 */
export function evaluateSolveGrade({ mode, difficulty, elapsedSeconds, checkCount }) {
  const target = getTargetSeconds(mode, difficulty);
  if (checkCount === 0 && elapsedSeconds <= target) {
    return {
      grade: 'S',
      gradeTitle: '邏輯大師',
      isPureLogic: true,
      targetSeconds: target,
    };
  }
  if (checkCount === 0 || (checkCount <= 1 && elapsedSeconds <= target)) {
    return {
      grade: 'A',
      gradeTitle: '推理高手',
      isPureLogic: checkCount === 0,
      targetSeconds: target,
    };
  }
  return {
    grade: 'B',
    gradeTitle: '成功解謎',
    isPureLogic: false,
    targetSeconds: target,
  };
}

/**
 * 純規則衝突檢查（不與正解比對、不劇透）
 * 檢查行列宮重複、殺手籠子重複/總和、箭頭總和
 * @param {import('../types/sudoku.js').CellState[]} cells
 * @param {import('../types/sudoku.js').PuzzleData} puzzle
 * @returns {Set<number>}
 */
export function findRuleViolations(cells, puzzle) {
  const violations = new Set();

  // 1. 行、列、3x3 宮重複檢查
  const checkUnit = (indices) => {
    /** @type {Map<number, number[]>} */
    const seen = new Map();
    for (const idx of indices) {
      const val = cells[idx]?.value || 0;
      if (val === 0) continue;
      if (!seen.has(val)) seen.set(val, []);
      seen.get(val).push(idx);
    }
    for (const list of seen.values()) {
      if (list.length > 1) {
        for (const idx of list) violations.add(idx);
      }
    }
  };

  for (let i = 0; i < 9; i++) {
    const row = [];
    const col = [];
    const box = [];
    const br = Math.floor(i / 3) * 3;
    const bc = (i % 3) * 3;
    for (let k = 0; k < 9; k++) {
      row.push(i * 9 + k);
      col.push(k * 9 + i);
      box.push((br + Math.floor(k / 3)) * 9 + (bc + (k % 3)));
    }
    checkUnit(row);
    checkUnit(col);
    checkUnit(box);
  }

  // 2. 殺手數獨：籠內不可重複 + 總和檢查
  if (puzzle?.mode === 'killer' && Array.isArray(puzzle.cages)) {
    for (const cage of puzzle.cages) {
      checkUnit(cage.cells);
      let sum = 0;
      let filled = 0;
      for (const idx of cage.cells) {
        const v = cells[idx]?.value || 0;
        if (v !== 0) {
          sum += v;
          filled++;
        }
      }
      const allFilled = filled === cage.cells.length;
      if ((allFilled && sum !== cage.sum) || (!allFilled && sum >= cage.sum)) {
        for (const idx of cage.cells) {
          if ((cells[idx]?.value || 0) !== 0) violations.add(idx);
        }
      }
    }
  }

  // 3. 箭頭數獨：圓圈 === 箭身總和檢查
  if (puzzle?.mode === 'arrow' && Array.isArray(puzzle.arrows)) {
    for (const arrow of puzzle.arrows) {
      const bulbVal = cells[arrow.bulb]?.value || 0;
      let shaftSum = 0;
      let emptyShaft = 0;
      for (const idx of arrow.shaft) {
        const v = cells[idx]?.value || 0;
        if (v === 0) emptyShaft++;
        else shaftSum += v;
      }
      if (bulbVal !== 0) {
        const minTotal = shaftSum + emptyShaft;
        const maxTotal = shaftSum + emptyShaft * 9;
        if (bulbVal < minTotal || bulbVal > maxTotal) {
          violations.add(arrow.bulb);
          for (const idx of arrow.shaft) {
            if ((cells[idx]?.value || 0) !== 0) violations.add(idx);
          }
        }
      } else if (shaftSum > 9) {
        for (const idx of arrow.shaft) {
          if ((cells[idx]?.value || 0) !== 0) violations.add(idx);
        }
      }
    }
  }

  return violations;
}

/**
 * @param {number[]} givens
 * @returns {import('../types/sudoku.js').CellState[]}
 */
function createInitialCells(givens) {
  return givens.map((val) => ({
    value: val,
    given: val !== 0,
    corner: [],
    center: [],
    color: null,
  }));
}

/**
 * @param {import('../types/sudoku.js').CellState[]} cells
 * @returns {import('../types/sudoku.js').CellState[]}
 */
function cloneCells(cells) {
  return cells.map((c) => ({
    value: c.value,
    given: c.given,
    corner: [...c.corner],
    center: [...c.center],
    color: c.color,
  }));
}

function loadSavedShortcuts() {
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHORTCUTS };
    return { ...DEFAULT_SHORTCUTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
}

class GameStore {
  constructor() {
    /** @type {Set<Function>} */
    this.listeners = new Set();

    /** @type {Set<Function>} */
    this.timerListeners = new Set();

    /** @type {Set<Function>} */
    this.saveListeners = new Set();

    /** @type {import('../types/sudoku.js').PuzzleData | null} */
    this.puzzle = null;

    /** @type {import('../types/sudoku.js').CellState[]} */
    this.cells = createInitialCells(new Array(81).fill(0));

    /** @type {Set<number>} */
    this.selected = new Set();

    /** @type {number | null} */
    this.primaryCell = null;

    /** @type {import('../types/sudoku.js').InputMode} */
    this.inputMode = 'normal';

    /** @type {import('../types/sudoku.js').CellState[][]} */
    this.history = [];

    /** @type {import('../types/sudoku.js').CellState[][]} */
    this.future = [];

    /** @type {Set<number>} */
    this.errorCells = new Set();

    /** @type {string} */
    this.statusMessage = '';

    /** @type {boolean} */
    this.isGenerating = false;

    /** @type {boolean} */
    this.isPaused = false;

    /** @type {boolean} */
    this.isSolved = false;

    /** @type {number} */
    this.elapsedSeconds = 0;

    /** @type {import('../types/sudoku.js').ShortcutMap} */
    this.shortcuts = loadSavedShortcuts();

    /** @type {Record<string, Set<string>>} */
    this.eliminatedCombos = {};

    /** @type {string | null} */
    this.selectedArrowId = null;

    /** @type {number} */
    this.checkCount = 0;

    /** @type {number} */
    this.undoCount = 0;

    /** @type {number} */
    this.hintCount = 0;

    /** @type {Object | null} */
    this.victorySummary = null;

    /** @type {number | null} */
    this.pendingDigit = null;

    /** @type {number} */
    this.localRevision = 0;

    /** @type {number} */
    this.syncedRevision = 0;

    /** @type {number} */
    this.baseCloudRevision = 0;

    /** @type {string | null} */
    this.localUpdatedAt = null;
  }

  /**
   * @param {Function} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * 獨立訂閱計時器更新，避免每秒重繪整個棋盤與數字按鈕造成閃爍
   * @param {Function} listener
   * @returns {() => void}
   */
  subscribeTimer(listener) {
    this.timerListeners.add(listener);
    return () => this.timerListeners.delete(listener);
  }

  notifyTimer() {
    for (const fn of this.timerListeners) {
      fn(this);
    }
  }

  subscribeSave(listener) {
    this.saveListeners.add(listener);
    return () => this.saveListeners.delete(listener);
  }

  notify(shouldSave = false) {
    if (shouldSave && this.puzzle && !this.isGenerating) {
      this.localRevision += 1;
      this.localUpdatedAt = new Date().toISOString();
      this.saveProgress();
      for (const fn of this.saveListeners) {
        fn(this);
      }
    }
    for (const fn of this.listeners) {
      fn(this);
    }
  }

  saveProgress() {
    if (!this.puzzle) return;
    try {
      const serializedEliminated = {};
      for (const [k, set] of Object.entries(this.eliminatedCombos)) {
        serializedEliminated[k] = Array.from(set);
      }
      const payload = {
        schemaVersion: 1,
        localRevision: this.localRevision,
        syncedRevision: this.syncedRevision,
        baseCloudRevision: this.baseCloudRevision,
        updatedAt: this.localUpdatedAt || new Date().toISOString(),
        puzzle: this.puzzle,
        cells: this.cells,
        elapsedSeconds: this.elapsedSeconds,
        isSolved: this.isSolved,
        checkCount: this.checkCount,
        undoCount: this.undoCount,
        hintCount: this.hintCount,
        eliminatedCombos: serializedEliminated,
      };
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // ignore storage quota errors
    }
  }

  /**
   * 輸出給 Cloud Firestore 儲存的標準格式（含 schemaVersion, revision, updatedAt）
   * @param {number} nextRevision
   */
  exportCloudSavePayload(nextRevision) {
    const serializedEliminated = {};
    for (const [k, set] of Object.entries(this.eliminatedCombos)) {
      serializedEliminated[k] = Array.from(set);
    }
    return {
      schemaVersion: 1,
      revision: nextRevision,
      updatedAt: new Date().toISOString(),
      puzzle: this.puzzle,
      cells: this.cells,
      elapsedSeconds: this.elapsedSeconds,
      isSolved: this.isSolved,
      checkCount: this.checkCount,
      undoCount: this.undoCount,
      hintCount: this.hintCount,
      eliminatedCombos: serializedEliminated,
      stats: this.loadAllStats(),
      shortcuts: this.shortcuts,
    };
  }

  /**
   * 套用雲端存檔並寫入本機快取
   * @param {Object} data
   */
  applyCloudSavePayload(data) {
    if (!data?.puzzle || !Array.isArray(data.cells) || data.cells.length !== 81) return;

    this.puzzle = data.puzzle;
    this.cells = data.cells.map((c) => ({
      value: Number(c.value) || 0,
      given: Boolean(c.given),
      corner: Array.isArray(c.corner) ? c.corner : [],
      center: Array.isArray(c.center) ? c.center : [],
      color: c.color ?? null,
    }));
    this.elapsedSeconds = Number(data.elapsedSeconds) || 0;
    this.isSolved = Boolean(data.isSolved);
    this.checkCount = Number(data.checkCount) || 0;
    this.undoCount = Number(data.undoCount) || 0;
    this.hintCount = Number(data.hintCount) || 0;
    this.eliminatedCombos = {};
    if (data.eliminatedCombos && typeof data.eliminatedCombos === 'object') {
      for (const [k, arr] of Object.entries(data.eliminatedCombos)) {
        if (Array.isArray(arr)) {
          this.eliminatedCombos[k] = new Set(arr);
        }
      }
    }
    if (data.stats && typeof data.stats === 'object' && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(data.stats));
      } catch {
        // ignore
      }
    }
    if (data.shortcuts && typeof data.shortcuts === 'object') {
      this.updateShortcuts(data.shortcuts);
    }

    const rev = Number(data.revision) || 1;
    this.baseCloudRevision = rev;
    this.syncedRevision = rev;
    this.localRevision = rev;
    this.localUpdatedAt = data.updatedAt || new Date().toISOString();

    this.selected = new Set([40]);
    this.primaryCell = 40;
    this.history = [];
    this.future = [];
    this.errorCells = new Set();
    this.selectedArrowId = null;
    this.victorySummary = null;
    this.pendingDigit = null;
    this.isPaused = false;
    this.statusMessage = '已從雲端還原跨裝置進度';
    this.saveProgress();
    this.notify(false);
    this.notifyTimer();
  }

  /**
   * 嘗試從 localStorage 還原上次的盤面、筆記、塗色與計時器
   * @returns {boolean}
   */
  restoreProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data?.puzzle || !Array.isArray(data.cells) || data.cells.length !== 81) {
        return false;
      }

      this.puzzle = data.puzzle;
      this.cells = data.cells.map((c) => ({
        value: Number(c.value) || 0,
        given: Boolean(c.given),
        corner: Array.isArray(c.corner) ? c.corner : [],
        center: Array.isArray(c.center) ? c.center : [],
        color: c.color ?? null,
      }));
      this.elapsedSeconds = Number(data.elapsedSeconds) || 0;
      this.isSolved = Boolean(data.isSolved);
      this.checkCount = Number(data.checkCount) || 0;
      this.undoCount = Number(data.undoCount) || 0;
      this.hintCount = Number(data.hintCount) || 0;
      this.localRevision = Number(data.localRevision) || 0;
      this.syncedRevision = Number(data.syncedRevision) || 0;
      this.baseCloudRevision = Number(data.baseCloudRevision) || 0;
      this.localUpdatedAt = data.updatedAt || null;
      this.victorySummary = null;
      this.eliminatedCombos = {};
      if (data.eliminatedCombos && typeof data.eliminatedCombos === 'object') {
        for (const [k, arr] of Object.entries(data.eliminatedCombos)) {
          if (Array.isArray(arr)) {
            this.eliminatedCombos[k] = new Set(arr);
          }
        }
      }
      this.selected = new Set([40]);
      this.primaryCell = 40;
      this.history = [];
      this.future = [];
      this.errorCells = new Set();
      this.selectedArrowId = null;
      this.isPaused = false;
      this.statusMessage = '已自動還原上次解題進度';
      this.notify(false);
      return true;
    } catch {
      return false;
    }
  }

  setGenerating(flag) {
    this.isGenerating = flag;
    this.notify();
  }

  /**
   * @param {import('../types/sudoku.js').PuzzleData} puzzle
   */
  loadPuzzle(puzzle) {
    this.puzzle = puzzle;
    this.cells = createInitialCells(puzzle.givens);
    this.selected = new Set([40]);
    this.primaryCell = 40;
    this.history = [];
    this.future = [];
    this.errorCells = new Set();
    this.eliminatedCombos = {};
    this.selectedArrowId = null;
    this.isPaused = false;
    this.isSolved = false;
    this.elapsedSeconds = 0;
    this.checkCount = 0;
    this.undoCount = 0;
    this.hintCount = 0;
    this.victorySummary = null;
    this.pendingDigit = null;
    this.statusMessage = '新題目已就緒';
    this.notify(true);
  }

  /**
   * 重玩目前這一局（保留原題目與題號，清空已填數字、筆記、塗色並歸零計時器）
   */
  restartCurrentPuzzle() {
    if (!this.puzzle) return;
    this.cells = createInitialCells(this.puzzle.givens);
    this.selected = new Set([40]);
    this.primaryCell = 40;
    this.history = [];
    this.future = [];
    this.errorCells = new Set();
    this.eliminatedCombos = {};
    this.selectedArrowId = null;
    this.isPaused = false;
    this.isSolved = false;
    this.elapsedSeconds = 0;
    this.checkCount = 0;
    this.undoCount = 0;
    this.hintCount = 0;
    this.victorySummary = null;
    this.pendingDigit = null;
    this.statusMessage = '已重開本局，重新開始推理！';
    this.notify(true);
    this.notifyTimer();
  }

  tickTimer() {
    if (!this.puzzle || this.isPaused || this.isGenerating || this.isSolved) return;
    this.elapsedSeconds += 1;
    if (this.elapsedSeconds % 5 === 0) {
      this.saveProgress();
    }
    this.notifyTimer();
  }

  togglePause() {
    if (!this.puzzle || this.isSolved) return;
    this.isPaused = !this.isPaused;
    this.notify();
  }

  /**
   * 切換輸入模式，並支援「先選數字/先填數字，再按確定或角落筆記」的雙向操作流
   * @param {import('../types/sudoku.js').InputMode} mode
   */
  setInputMode(mode) {
    this.inputMode = mode;

    // 1. 若有鎖定的待填數字且目前選中了可編輯格，直接依選擇的模式寫入
    if (this.pendingDigit !== null && this.selected.size > 0 && (mode === 'normal' || mode === 'corner')) {
      const editable = Array.from(this.selected).filter((idx) => !this.cells[idx].given);
      if (editable.length > 0) {
        const d = this.pendingDigit;
        this.pendingDigit = null;
        this.inputDigit(d, mode);
        return;
      }
    }

    // 2. 若未鎖定數字，但剛填入的單格為「確定數字 <-> 單一角落筆記」，切換按鈕時協助轉換
    if (this.pendingDigit === null && this.selected.size === 1) {
      const idx = Array.from(this.selected)[0];
      const cell = this.cells[idx];
      if (cell && !cell.given) {
        if (mode === 'corner' && cell.value !== 0) {
          this.pushHistory();
          const val = cell.value;
          cell.value = 0;
          if (!cell.corner.includes(val)) {
            cell.corner = [...cell.corner, val].sort((a, b) => a - b);
          }
          this.statusMessage = `已將 ${val} 轉為角落筆記`;
          this.notify(true);
          return;
        }
        if (mode === 'normal' && cell.value === 0 && cell.corner.length === 1) {
          this.pushHistory();
          const val = cell.corner[0];
          cell.value = val;
          this.checkWinCondition();
          this.statusMessage = `已將角落筆記 ${val} 設為確定數字`;
          this.notify(true);
          return;
        }
      }
    }

    this.notify();
  }

  /**
   * @param {number} idx
   * @param {'replace' | 'toggle' | 'add'} action
   */
  selectCell(idx, action = 'replace') {
    if (idx < 0 || idx >= 81) return;
    if (action === 'replace') {
      this.selected = new Set([idx]);
      this.primaryCell = idx;
    } else if (action === 'add') {
      this.selected.add(idx);
      this.primaryCell = idx;
    } else if (action === 'toggle') {
      if (this.selected.has(idx)) {
        this.selected.delete(idx);
        if (this.primaryCell === idx) {
          this.primaryCell = this.selected.size > 0 ? Array.from(this.selected).pop() : null;
        }
      } else {
        this.selected.add(idx);
        this.primaryCell = idx;
      }
    }
    this.selectedArrowId = null;

    // 若處於「先選數字 (pendingDigit)」模式，點選可編輯格即自動填入
    if (action === 'replace' && this.pendingDigit !== null && !this.cells[idx].given) {
      this.inputDigit(this.pendingDigit);
      return;
    }

    this.notify();
  }

  /**
   * @param {number[]} indices
   * @param {number | null} [primaryIdx]
   * @param {string | null} [arrowId]
   */
  setSelection(indices, primaryIdx = null, arrowId = null) {
    this.selected = new Set(indices.filter((i) => i >= 0 && i < 81));
    this.primaryCell = primaryIdx ?? (indices.length > 0 ? indices[indices.length - 1] : null);
    this.selectedArrowId = arrowId;
    this.notify();
  }

  /**
   * 雙擊格子自動全選盤面上所有相同數字（或相同候選數）的格子
   * @param {number} idx
   */
  selectAllMatching(idx) {
    const target = this.cells[idx];
    if (!target) return;

    const matched = [];
    if (target.value !== 0) {
      for (let i = 0; i < 81; i++) {
        if (this.cells[i].value === target.value) {
          matched.push(i);
        }
      }
      this.statusMessage = `已全選所有數字 ${target.value}（共 ${matched.length} 格）`;
    } else if (target.center.length > 0 || target.corner.length > 0) {
      const targetMarks = target.center.length > 0 ? target.center : target.corner;
      const key = targetMarks.join(',');
      for (let i = 0; i < 81; i++) {
        const c = this.cells[i];
        if (c.value !== 0) continue;
        const marks = target.center.length > 0 ? c.center : c.corner;
        if (marks.join(',') === key) {
          matched.push(i);
        }
      }
      this.statusMessage = `已全選相同筆記 [${key}]（共 ${matched.length} 格）`;
    } else {
      matched.push(idx);
    }

    this.selected = new Set(matched);
    this.primaryCell = idx;
    this.selectedArrowId = null;
    this.notify();
  }

  /**
   * @param {number} dRow
   * @param {number} dCol
   * @param {boolean} extend
   */
  moveSelection(dRow, dCol, extend = false) {
    const base = this.primaryCell ?? 40;
    const row = Math.floor(base / 9);
    const col = base % 9;
    const nextRow = (row + dRow + 9) % 9;
    const nextCol = (col + dCol + 9) % 9;
    const nextIdx = nextRow * 9 + nextCol;
    this.selectCell(nextIdx, extend ? 'add' : 'replace');
  }

  pushHistory() {
    this.history.push(cloneCells(this.cells));
    this.future = [];
  }

  undo() {
    if (this.history.length === 0) return;
    this.future.push(cloneCells(this.cells));
    this.cells = this.history.pop();
    this.undoCount += 1;
    this.errorCells.clear();
    this.statusMessage = '已回到上一步';
    this.notify(true);
  }

  redo() {
    if (this.future.length === 0) return;
    this.history.push(cloneCells(this.cells));
    this.cells = this.future.pop();
    this.errorCells.clear();
    this.statusMessage = '已前進到下一步';
    this.notify(true);
  }

  /**
   * @param {number} digit 1..9
   * @param {'normal' | 'corner' | 'center' | null} [modeOverride=null]
   */
  inputDigit(digit, modeOverride = null) {
    if (this.isPaused || this.isGenerating) return;
    if (digit < 1 || digit > 9) return;

    const activeMode = modeOverride ?? this.inputMode;

    if (activeMode === 'color') {
      const colorIdx = digit - 1;
      if (colorIdx < 6) {
        this.applyColor(`c${colorIdx + 1}`);
      }
      return;
    }

    const editable = Array.from(this.selected).filter((idx) => !this.cells[idx].given);
    // 若尚未選中可編輯格，將此數字設為「待填入數字 (pendingDigit)」，可先選數字再點格或切換模式
    if (editable.length === 0) {
      this.pendingDigit = this.pendingDigit === digit ? null : digit;
      this.statusMessage = this.pendingDigit
        ? `已選取數字 ${this.pendingDigit}，請點選格子或「確定 / 角落筆記」`
        : '';
      this.notify();
      return;
    }

    this.pushHistory();
    this.errorCells.clear();

    if (activeMode === 'normal') {
      const allSame = editable.every((idx) => this.cells[idx].value === digit);
      for (const idx of editable) {
        this.cells[idx].value = allSame ? 0 : digit;
      }
      this.checkWinCondition();
    } else if (activeMode === 'corner' || activeMode === 'center') {
      const field = activeMode;
      const targets = editable.filter((idx) => this.cells[idx].value === 0);
      if (targets.length === 0) {
        this.history.pop();
        return;
      }
      const allHave = targets.every((idx) => this.cells[idx][field].includes(digit));
      for (const idx of targets) {
        const arr = this.cells[idx][field];
        if (allHave) {
          this.cells[idx][field] = arr.filter((d) => d !== digit);
        } else if (!arr.includes(digit)) {
          this.cells[idx][field] = [...arr, digit].sort((a, b) => a - b);
        }
      }
    }

    this.statusMessage = '';
    this.notify(true);
  }

  /**
   * @param {string | null} colorId
   */
  applyColor(colorId) {
    if (this.isPaused || this.isGenerating || this.selected.size === 0) return;
    this.pushHistory();
    const indices = Array.from(this.selected);
    const allSameColor = colorId !== null && indices.every((idx) => this.cells[idx].color === colorId);

    for (const idx of indices) {
      this.cells[idx].color = allSameColor ? null : colorId;
    }
    this.notify(true);
  }

  clearSelected() {
    if (this.isPaused || this.isGenerating || this.selected.size === 0) return;
    const indices = Array.from(this.selected);
    const hasValueOrMarks = indices.some((idx) => {
      const c = this.cells[idx];
      return (!c.given && c.value !== 0) || c.corner.length > 0 || c.center.length > 0;
    });
    const hasColor = indices.some((idx) => this.cells[idx].color !== null);

    if (!hasValueOrMarks && !hasColor) return;

    this.pushHistory();
    this.errorCells.clear();

    if (hasValueOrMarks) {
      for (const idx of indices) {
        const c = this.cells[idx];
        if (!c.given) {
          if (c.value !== 0) {
            c.value = 0;
          } else {
            c.corner = [];
            c.center = [];
          }
        }
      }
    } else if (hasColor) {
      for (const idx of indices) {
        this.cells[idx].color = null;
      }
    }

    this.notify(true);
  }

  /**
   * 手動檢查盤面：純規則衝突檢查（行列宮重複 / 殺手籠子 / 箭頭總和），不與正解比對
   */
  checkBoard() {
    if (!this.puzzle) return;
    if (!this.isSolved) {
      this.checkCount += 1;
    }
    this.errorCells = findRuleViolations(this.cells, this.puzzle);
    let filledCount = 0;
    for (let i = 0; i < 81; i++) {
      if (this.cells[i].value !== 0) filledCount++;
    }

    if (this.errorCells.size > 0) {
      this.statusMessage = `發現 ${this.errorCells.size} 格違反數獨規則（已標記紅框）`;
    } else if (filledCount === 81) {
      this.handlePuzzleSolved();
    } else {
      this.statusMessage = `目前盤面符合所有規則（已填 ${filledCount} 格，無任何衝突）`;
    }
    this.notify(true);
  }

  checkWinCondition() {
    if (!this.puzzle || this.isSolved) return;
    for (let i = 0; i < 81; i++) {
      if (this.cells[i].value !== this.puzzle.solution[i]) {
        return;
      }
    }
    this.handlePuzzleSolved();
  }

  loadAllStats() {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(STATS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  handlePuzzleSolved() {
    if (!this.puzzle || this.isSolved) return;
    this.isSolved = true;
    this.statusMessage = '恭喜完成本局！全盤數字完全正確！';

    const { mode, difficulty } = this.puzzle;
    const gradeInfo = evaluateSolveGrade({
      mode,
      difficulty,
      elapsedSeconds: this.elapsedSeconds,
      checkCount: this.checkCount,
    });

    const statsKey = `${mode}_${difficulty}`;
    const allStats = this.loadAllStats();
    const prev = allStats[statsKey] || { clearCount: 0, bestSeconds: null };

    const isFirstClear = prev.bestSeconds === null;
    const isNewBest = isFirstClear || this.elapsedSeconds < prev.bestSeconds;
    const fasterBySeconds = !isFirstClear && this.elapsedSeconds < prev.bestSeconds
      ? prev.bestSeconds - this.elapsedSeconds
      : 0;

    const nextBest = isNewBest ? this.elapsedSeconds : prev.bestSeconds;
    const nextClearCount = (Number(prev.clearCount) || 0) + 1;

    allStats[statsKey] = {
      clearCount: nextClearCount,
      bestSeconds: nextBest,
    };

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(allStats));
      }
    } catch {
      // ignore storage quota errors
    }

    this.victorySummary = {
      mode,
      difficulty,
      code: this.puzzle.code || '',
      elapsedSeconds: this.elapsedSeconds,
      checkCount: this.checkCount,
      undoCount: this.undoCount,
      hintCount: this.hintCount,
      ...gradeInfo,
      isFirstClear,
      isNewBest,
      fasterBySeconds,
      clearCount: nextClearCount,
      bestSeconds: nextBest,
    };
  }

  /**
   * @param {string} cageId
   * @param {string} comboKey
   */
  toggleComboEliminated(cageId, comboKey) {
    if (!this.eliminatedCombos[cageId]) {
      this.eliminatedCombos[cageId] = new Set();
    }
    const set = this.eliminatedCombos[cageId];
    if (set.has(comboKey)) {
      set.delete(comboKey);
    } else {
      set.add(comboKey);
    }
    this.notify(true);
  }

  /**
   * 將剩餘候選數一鍵填入該殺手籠子所有空白格的中央筆記
   * @param {string} cageId
   * @param {number[]} digits
   */
  fillCageCandidates(cageId, digits) {
    if (!this.puzzle || digits.length === 0) return;
    const cage = this.puzzle.cages.find((c) => c.id === cageId);
    if (!cage) return;

    const emptyCells = cage.cells.filter((idx) => this.cells[idx].value === 0);
    if (emptyCells.length === 0) return;

    this.pushHistory();
    this.hintCount += 1;
    for (const idx of emptyCells) {
      const existing = new Set(this.cells[idx].center);
      for (const d of digits) existing.add(d);
      this.cells[idx].center = Array.from(existing).sort((a, b) => a - b);
    }
    this.statusMessage = `已將 [${digits.join('')}] 填入籠子空白格的中央筆記`;
    this.notify(true);
  }

  /**
   * @param {import('../types/sudoku.js').ShortcutMap} nextMap
   */
  updateShortcuts(nextMap) {
    this.shortcuts = { ...nextMap };
    try {
      localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(this.shortcuts));
    } catch {
      // ignore storage quota errors
    }
    this.notify();
  }

  resetShortcuts() {
    this.updateShortcuts({ ...DEFAULT_SHORTCUTS });
  }
}

export const gameStore = new GameStore();
