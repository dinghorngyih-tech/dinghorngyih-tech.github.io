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
  }

  /**
   * @param {Function} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(shouldSave = false) {
    if (shouldSave && this.puzzle && !this.isGenerating) {
      this.saveProgress();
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
        puzzle: this.puzzle,
        cells: this.cells,
        elapsedSeconds: this.elapsedSeconds,
        isSolved: this.isSolved,
        checkCount: this.checkCount,
        undoCount: this.undoCount,
        hintCount: this.hintCount,
        eliminatedCombos: serializedEliminated,
      };
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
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
    this.statusMessage = '新題目已就緒';
    this.notify(true);
  }

  tickTimer() {
    if (!this.puzzle || this.isPaused || this.isGenerating || this.isSolved) return;
    this.elapsedSeconds += 1;
    this.notify(this.elapsedSeconds % 5 === 0);
  }

  togglePause() {
    if (!this.puzzle || this.isSolved) return;
    this.isPaused = !this.isPaused;
    this.notify();
  }

  /**
   * @param {import('../types/sudoku.js').InputMode} mode
   */
  setInputMode(mode) {
    this.inputMode = mode;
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
    this.statusMessage = '已復原上一步';
    this.notify(true);
  }

  redo() {
    if (this.future.length === 0) return;
    this.history.push(cloneCells(this.cells));
    this.cells = this.future.pop();
    this.errorCells.clear();
    this.statusMessage = '已重做';
    this.notify(true);
  }

  /**
   * @param {number} digit 1..9
   * @param {'normal' | 'corner' | 'center' | null} [modeOverride=null]
   */
  inputDigit(digit, modeOverride = null) {
    if (this.isPaused || this.isGenerating || this.selected.size === 0) return;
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
    if (editable.length === 0) return;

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
   * 手動檢查盤面（預設不即時報錯）
   */
  checkBoard() {
    if (!this.puzzle) return;
    if (!this.isSolved) {
      this.checkCount += 1;
    }
    this.errorCells.clear();
    let filledCount = 0;

    for (let i = 0; i < 81; i++) {
      const val = this.cells[i].value;
      if (val !== 0) {
        filledCount++;
        if (val !== this.puzzle.solution[i]) {
          this.errorCells.add(i);
        }
      }
    }

    if (this.errorCells.size > 0) {
      this.statusMessage = `發現 ${this.errorCells.size} 格與唯一解不符（已標記紅框）`;
    } else if (filledCount === 81) {
      this.handlePuzzleSolved();
    } else {
      this.statusMessage = `目前填入的 ${filledCount} 格全部正確，繼續加油！`;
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
