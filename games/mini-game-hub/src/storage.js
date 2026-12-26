/**
 * 獨立存檔管理層 (Local-First Storage Adapter)
 * ------------------------------------------------------------
 * - 目前階段 (V1) 使用 localStorage 實作，免登入即玩。
 * - 統一存檔格式：
 *   {
 *     schemaVersion: 1,          // 整數，供未來改版資料遷移使用
 *     revision: 1,               // 整數，每次存檔遞增，供未來衝突比對
 *     updatedAt: ISO 8601 字串,  // 最後更新時間
 *     data: { ... }              // 實際遊戲狀態與統計資料
 *   }
 * - 未來串接 Firebase Auth / Firestore 時，只需實作相同的
 *   load() / save(envelope) / clear() 非同步介面，並指向
 *   `users/{uid}/saves/slot1` 即可無縫切換。
 */
const root = globalThis;

  const STORAGE_KEY = 'mini_game_hub_save_v1';
  const SCHEMA_VERSION = 1;
  const VALID_GAMES = new Set(['hub', 'sudoku', 'chemistry', 'chess', 'g2048']);
  const VALID_THEMES = new Set(['light', 'dark']);
  const VALID_SUDOKU_DIFF = new Set(['easy', 'medium', 'hard']);
  const VALID_CHEM_LEVELS = new Set([6, 8, 12]);
  const VALID_CHESS_MODES = new Set(['ai', 'pvp']);
  const VALID_CHESS_DIFF = new Set([1, 2, 3]);
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
  }

  function hasDangerousKey(obj, depth) {
    if (depth > 8 || !isPlainObject(obj)) return false;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (DANGEROUS_KEYS.has(k)) return true;
      const v = obj[k];
      if (isPlainObject(v) && hasDangerousKey(v, depth + 1)) return true;
    }
    return false;
  }

  function clampInt(val, min, max, fallback) {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    const n = Math.trunc(val);
    if (n < min || n > max) return fallback;
    return n;
  }

  function safeOptionalInt(val, min, max) {
    if (val === null || val === undefined) return null;
    if (typeof val !== 'number' || !Number.isFinite(val)) return null;
    const n = Math.trunc(val);
    if (n < min || n > max) return null;
    return n;
  }

  function safeIsoString(val) {
    if (typeof val !== 'string') return new Date().toISOString();
    const ts = Date.parse(val);
    if (Number.isNaN(ts)) return new Date().toISOString();
    return new Date(ts).toISOString();
  }

  function createDefaultData() {
    return {
      activeGame: 'hub',
      theme: 'light',
      sudoku: {
        difficulty: 'medium',
        wins: 0,
        bestTimeSec: null,
        board: null
      },
      chemistry: {
        level: 8,
        wins: 0,
        bestMoves: null
      },
      chess: {
        mode: 'ai',
        difficulty: 2,
        winsWhite: 0,
        winsBlack: 0
      },
      g2048: {
        score: 0,
        bestScore: 0,
        plays: 0,
        wins: 0,
        grid: null
      }
    };
  }

  function createDefaultEnvelope() {
    return {
      schemaVersion: SCHEMA_VERSION,
      revision: 0,
      updatedAt: new Date().toISOString(),
      data: createDefaultData()
    };
  }

  function validateSudokuBoard(raw) {
    if (!isPlainObject(raw)) return null;
    const { puzzle, solution, values, notes, mistakes, hintsLeft, elapsedSec, difficulty } = raw;
    if (!Array.isArray(puzzle) || puzzle.length !== 81) return null;
    if (!Array.isArray(solution) || solution.length !== 81) return null;
    if (!Array.isArray(values) || values.length !== 81) return null;

    const cleanPuzzle = new Array(81);
    const cleanSolution = new Array(81);
    const cleanValues = new Array(81);
    for (let i = 0; i < 81; i += 1) {
      const p = clampInt(puzzle[i], 0, 9, -1);
      const s = clampInt(solution[i], 1, 9, -1);
      const v = clampInt(values[i], 0, 9, -1);
      if (p === -1 || s === -1 || v === -1) return null;
      cleanPuzzle[i] = p;
      cleanSolution[i] = s;
      cleanValues[i] = v;
    }

    const cleanNotes = [];
    for (let i = 0; i < 81; i += 1) {
      const cellNotes = Array.isArray(notes) && Array.isArray(notes[i]) ? notes[i] : [];
      const set = new Set();
      for (let j = 0; j < cellNotes.length && j < 9; j += 1) {
        const n = clampInt(cellNotes[j], 1, 9, -1);
        if (n !== -1) set.add(n);
      }
      cleanNotes.push(Array.from(set).sort((a, b) => a - b));
    }

    return {
      difficulty: VALID_SUDOKU_DIFF.has(difficulty) ? difficulty : 'medium',
      puzzle: cleanPuzzle,
      solution: cleanSolution,
      values: cleanValues,
      notes: cleanNotes,
      mistakes: clampInt(mistakes, 0, 3, 0),
      hintsLeft: clampInt(hintsLeft, 0, 3, 3),
      elapsedSec: clampInt(elapsedSec, 0, 86400 * 7, 0)
    };
  }

  function validate2048Grid(raw) {
    if (!Array.isArray(raw) || raw.length !== 16) return null;
    const out = new Array(16);
    for (let i = 0; i < 16; i += 1) {
      const n = raw[i];
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 1048576) {
        return null;
      }
      if (n !== 0 && (n & (n - 1)) !== 0) {
        return null;
      }
      out[i] = n;
    }
    return out;
  }

  /**
   * 驗證並正規化存檔物件。
   * @param {unknown} raw
   * @returns {{ ok: boolean, recovered: boolean, reason: string, envelope: object }}
   */
  function validateEnvelope(raw) {
    if (!isPlainObject(raw) || hasDangerousKey(raw, 0)) {
      return {
        ok: false,
        recovered: true,
        reason: '存檔格式不正確或包含不安全欄位，已安全重置。',
        envelope: createDefaultEnvelope()
      };
    }

    const version = clampInt(raw.schemaVersion, 1, SCHEMA_VERSION, -1);
    if (version === -1) {
      return {
        ok: false,
        recovered: true,
        reason: '存檔版本不支援，已安全重置為預設狀態。',
        envelope: createDefaultEnvelope()
      };
    }

    if (!isPlainObject(raw.data)) {
      return {
        ok: false,
        recovered: true,
        reason: '存檔內容缺失，已安全重置。',
        envelope: createDefaultEnvelope()
      };
    }

    const defaults = createDefaultData();
    const d = raw.data;
    const rawSudoku = isPlainObject(d.sudoku) ? d.sudoku : {};
    const rawChem = isPlainObject(d.chemistry) ? d.chemistry : {};
    const rawChess = isPlainObject(d.chess) ? d.chess : {};
    const raw2048 = isPlainObject(d.g2048) ? d.g2048 : {};

    const cleanData = {
      activeGame: VALID_GAMES.has(d.activeGame) ? d.activeGame : defaults.activeGame,
      theme: VALID_THEMES.has(d.theme) ? d.theme : defaults.theme,
      sudoku: {
        difficulty: VALID_SUDOKU_DIFF.has(rawSudoku.difficulty) ? rawSudoku.difficulty : 'medium',
        wins: clampInt(rawSudoku.wins, 0, 1000000, 0),
        bestTimeSec: safeOptionalInt(rawSudoku.bestTimeSec, 1, 86400 * 7),
        board: validateSudokuBoard(rawSudoku.board)
      },
      chemistry: {
        level: VALID_CHEM_LEVELS.has(rawChem.level) ? rawChem.level : 8,
        wins: clampInt(rawChem.wins, 0, 1000000, 0),
        bestMoves: safeOptionalInt(rawChem.bestMoves, 1, 100000)
      },
      chess: {
        mode: VALID_CHESS_MODES.has(rawChess.mode) ? rawChess.mode : 'ai',
        difficulty: VALID_CHESS_DIFF.has(rawChess.difficulty) ? rawChess.difficulty : 2,
        winsWhite: clampInt(rawChess.winsWhite, 0, 1000000, 0),
        winsBlack: clampInt(rawChess.winsBlack, 0, 1000000, 0)
      },
      g2048: {
        score: clampInt(raw2048.score, 0, 100000000, 0),
        bestScore: clampInt(raw2048.bestScore, 0, 100000000, 0),
        plays: clampInt(raw2048.plays, 0, 1000000, 0),
        wins: clampInt(raw2048.wins, 0, 1000000, 0),
        grid: validate2048Grid(raw2048.grid)
      }
    };

    return {
      ok: true,
      recovered: false,
      reason: '',
      envelope: {
        schemaVersion: SCHEMA_VERSION,
        revision: clampInt(raw.revision, 0, Number.MAX_SAFE_INTEGER - 1, 0),
        updatedAt: safeIsoString(raw.updatedAt),
        data: cleanData
      }
    };
  }

  /**
   * localStorage 轉接器（V1）
   * 未來切換 Firebase Firestore 時，可新增 FirestoreAdapter 替換此類別。
   */
  class LocalStorageAdapter {
    constructor(key) {
      this.key = key;
    }

    readRaw() {
      try {
        return root.localStorage.getItem(this.key);
      } catch (_err) {
        return null;
      }
    }

    writeRaw(serialized) {
      try {
        root.localStorage.setItem(this.key, serialized);
        return true;
      } catch (_err) {
        return false;
      }
    }

    remove() {
      try {
        root.localStorage.removeItem(this.key);
        return true;
      } catch (_err) {
        return false;
      }
    }
  }

  class StorageManager {
    constructor(adapter, debounceMs) {
      this.adapter = adapter;
      this.debounceMs = typeof debounceMs === 'number' ? debounceMs : 300;
      this.timerId = null;
      this.dirty = false;
      this.envelope = createDefaultEnvelope();
      this.lastNotice = '';
      this.onNotice = null;
    }

    init() {
      const rawText = this.adapter.readRaw();
      if (!rawText) {
        this.envelope = createDefaultEnvelope();
        return this.envelope;
      }

      if (rawText.length > 512 * 1024) {
        this.envelope = createDefaultEnvelope();
        this.lastNotice = '偵測到異常過大的存檔，已安全重置。';
        this.persistNow();
        return this.envelope;
      }

      try {
        const parsed = JSON.parse(rawText);
        const result = validateEnvelope(parsed);
        this.envelope = result.envelope;
        if (result.recovered) {
          this.lastNotice = result.reason;
          this.persistNow();
        }
      } catch (_err) {
        this.envelope = createDefaultEnvelope();
        this.lastNotice = '本機存檔損毀無法解析，已安全重置。';
        this.persistNow();
      }
      return this.envelope;
    }

    getData() {
      return this.envelope.data;
    }

    getMeta() {
      return {
        schemaVersion: this.envelope.schemaVersion,
        revision: this.envelope.revision,
        updatedAt: this.envelope.updatedAt,
        storageMode: 'localStorage（預留 Firestore: users/{uid}/saves/slot1）'
      };
    }

    scheduleSave() {
      this.dirty = true;
      if (this.timerId !== null) {
        root.clearTimeout(this.timerId);
      }
      this.timerId = root.setTimeout(() => {
        this.flush();
      }, this.debounceMs);
    }

    flush() {
      if (this.timerId !== null) {
        root.clearTimeout(this.timerId);
        this.timerId = null;
      }
      if (!this.dirty) return true;
      return this.persistNow();
    }

    persistNow() {
      this.dirty = false;
      this.envelope.schemaVersion = SCHEMA_VERSION;
      this.envelope.revision += 1;
      this.envelope.updatedAt = new Date().toISOString();
      try {
        const serialized = JSON.stringify(this.envelope);
        return this.adapter.writeRaw(serialized);
      } catch (_err) {
        if (typeof this.onNotice === 'function') {
          this.onNotice('存檔寫入失敗（可能是瀏覽器儲存空間已滿）。', 'error');
        }
        return false;
      }
    }

    exportJson() {
      this.flush();
      return JSON.stringify(this.envelope, null, 2);
    }

    importJson(jsonText) {
      if (typeof jsonText !== 'string' || jsonText.length === 0 || jsonText.length > 512 * 1024) {
        return { ok: false, message: '檔案大小不符限制或內容為空。' };
      }
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (_err) {
        return { ok: false, message: 'JSON 格式錯誤，無法匯入。' };
      }
      const result = validateEnvelope(parsed);
      if (!result.ok) {
        return { ok: false, message: result.reason };
      }
      this.envelope = result.envelope;
      this.persistNow();
      return { ok: true, message: '存檔匯入成功，已套用最新進度。' };
    }

    resetAll() {
      if (this.timerId !== null) {
        root.clearTimeout(this.timerId);
        this.timerId = null;
      }
      this.dirty = false;
      this.adapter.remove();
      this.envelope = createDefaultEnvelope();
      this.persistNow();
      return this.envelope;
    }
  }

  const adapter = new LocalStorageAdapter(STORAGE_KEY);
  const manager = new StorageManager(adapter, 300);

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('beforeunload', () => {
      manager.flush();
    });
    if (root.document && typeof root.document.addEventListener === 'function') {
      root.document.addEventListener('visibilitychange', () => {
        if (root.document.visibilityState === 'hidden') {
          manager.flush();
        }
      });
    }
  }

export const storage = manager;
export { SCHEMA_VERSION, validateEnvelope };
