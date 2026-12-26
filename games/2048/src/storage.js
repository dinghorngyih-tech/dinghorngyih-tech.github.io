/**
 * storage.js - 2048 遊戲獨立存檔管理層 (Local-First)
 * 預留未來無縫切換至 Firebase Firestore (users/{uid}/saves/slot1) 的介面與格式。
 */

const STORAGE_KEY = 'game_2048_save_slot1';
const CURRENT_SCHEMA_VERSION = 1;
const SAVE_DEBOUNCE_MS = 300;
const MAX_SAVE_BYTES = 64 * 1024;
const GRID_SIZE = 4;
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
    if (isPlainObject(obj[k]) && hasDangerousKey(obj[k], depth + 1)) return true;
  }
  return false;
}

function isValidTileValue(value) {
  if (typeof value !== 'number' || !Number.isInteger(value)) return false;
  if (value === 0) return true;
  if (value < 2 || value > 131072) return false;
  return (value & (value - 1)) === 0;
}

function isNonNegativeSafeInteger(value) {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function isValidBoard(board) {
  if (!Array.isArray(board) || board.length !== GRID_SIZE) return false;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    const row = board[r];
    if (!Array.isArray(row) || row.length !== GRID_SIZE) return false;
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!isValidTileValue(row[c])) return false;
    }
  }
  return true;
}

function isValidSettings(settings) {
  if (!isPlainObject(settings)) return false;
  const validSound = typeof settings.soundEnabled === 'boolean';
  const validTheme = settings.theme === 'light' || settings.theme === 'dark';
  return validSound && validTheme;
}

function isValidHistory(history) {
  if (history === null || history === undefined) return true;
  if (!isPlainObject(history)) return false;
  return isValidBoard(history.board) && isNonNegativeSafeInteger(history.score);
}

export function createEmptySaveData() {
  return {
    board: Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0)),
    score: 0,
    bestScore: 0,
    history: null,
    hasWon: false,
    keepPlaying: false,
    settings: {
      soundEnabled: true,
      theme: 'light'
    }
  };
}

export function validateSaveEnvelope(raw) {
  if (!isPlainObject(raw) || hasDangerousKey(raw, 0)) {
    return { valid: false, reason: '存檔格式不正確或包含不安全欄位' };
  }
  if (!isNonNegativeSafeInteger(raw.schemaVersion) || raw.schemaVersion < 1 || raw.schemaVersion > CURRENT_SCHEMA_VERSION) {
    return { valid: false, reason: '不支援的 schemaVersion 版本號' };
  }
  if (!isNonNegativeSafeInteger(raw.revision)) {
    return { valid: false, reason: '無效的 revision 欄位' };
  }
  if (typeof raw.updatedAt !== 'string' || Number.isNaN(Date.parse(raw.updatedAt))) {
    return { valid: false, reason: '無效的 updatedAt 時間戳記' };
  }

  const d = raw.data;
  if (!isPlainObject(d)) return { valid: false, reason: '缺少 data 資料區段' };
  if (!isValidBoard(d.board)) return { valid: false, reason: '無效的 4×4 盤面或數值' };
  if (!isNonNegativeSafeInteger(d.score) || !isNonNegativeSafeInteger(d.bestScore)) {
    return { valid: false, reason: '無效的分數欄位' };
  }
  if (!isValidHistory(d.history)) return { valid: false, reason: '無效的悔棋快照' };
  if (typeof d.hasWon !== 'boolean' || typeof d.keepPlaying !== 'boolean') {
    return { valid: false, reason: '無效的過關旗標' };
  }
  if (!isValidSettings(d.settings)) return { valid: false, reason: '無效的設定物件' };

  return {
    valid: true,
    envelope: {
      schemaVersion: raw.schemaVersion,
      revision: raw.revision,
      updatedAt: new Date(Date.parse(raw.updatedAt)).toISOString(),
      data: {
        board: d.board.map((row) => [...row]),
        score: d.score,
        bestScore: Math.max(d.bestScore, d.score),
        history: d.history
          ? { board: d.history.board.map((row) => [...row]), score: d.history.score }
          : null,
        hasWon: d.hasWon,
        keepPlaying: d.keepPlaying,
        settings: {
          soundEnabled: d.settings.soundEnabled,
          theme: d.settings.theme
        }
      }
    }
  };
}

function migrateSaveIfNeeded(envelope) {
  // 預留未來 schemaVersion 遷移入口
  return envelope;
}

class GameStorage {
  constructor(storageKey = STORAGE_KEY) {
    this.storageKey = storageKey;
    this.debounceTimer = null;
    this.pendingData = null;
    this.envelope = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      revision: 0,
      updatedAt: new Date().toISOString(),
      data: createEmptySaveData()
    };
    this.lastNotice = '';
  }

  load() {
    let rawText = null;
    try {
      rawText = window.localStorage.getItem(this.storageKey);
    } catch (_err) {
      return null;
    }

    if (!rawText) return null;

    if (rawText.length > MAX_SAVE_BYTES) {
      this.clear();
      this.lastNotice = '偵測到異常過大的存檔，已安全重置。';
      return null;
    }

    try {
      const parsed = JSON.parse(rawText);
      const check = validateSaveEnvelope(parsed);
      if (!check.valid) {
        this.clear();
        this.lastNotice = '本機存檔無效或損毀（' + check.reason + '），已安全重置。';
        return null;
      }
      this.envelope = migrateSaveIfNeeded(check.envelope);
      return this.envelope.data;
    } catch (_err) {
      this.clear();
      this.lastNotice = '本機存檔無法解析，已安全重置。';
      return null;
    }
  }

  getMeta() {
    return {
      schemaVersion: this.envelope.schemaVersion,
      revision: this.envelope.revision,
      updatedAt: this.envelope.updatedAt,
      storageMode: 'localStorage（預留 Firestore: users/{uid}/saves/slot1）'
    };
  }

  scheduleSave(data) {
    this.pendingData = data;
    if (this.debounceTimer !== null) window.clearTimeout(this.debounceTimer);
    this.debounceTimer = window.setTimeout(() => this.flush(), SAVE_DEBOUNCE_MS);
  }

  flush() {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (!this.pendingData) return true;
    const data = this.pendingData;
    this.pendingData = null;

    const candidate = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      revision: this.envelope.revision + 1,
      updatedAt: new Date().toISOString(),
      data
    };
    const check = validateSaveEnvelope(candidate);
    if (!check.valid) return false;

    this.envelope = check.envelope;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.envelope));
      return true;
    } catch (_err) {
      return false;
    }
  }

  exportJson() {
    this.flush();
    return JSON.stringify(this.envelope, null, 2);
  }

  importJson(jsonText) {
    if (typeof jsonText !== 'string' || jsonText.length === 0 || jsonText.length > MAX_SAVE_BYTES) {
      return { ok: false, message: '檔案大小不符限制或內容為空。' };
    }
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (_err) {
      return { ok: false, message: 'JSON 格式錯誤，無法匯入。' };
    }
    const check = validateSaveEnvelope(parsed);
    if (!check.valid) {
      return { ok: false, message: '存檔驗證失敗：' + check.reason };
    }
    this.envelope = migrateSaveIfNeeded(check.envelope);
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.envelope));
    } catch (_err) {
      return { ok: false, message: '寫入本機存檔失敗。' };
    }
    return { ok: true, message: '存檔匯入成功！' };
  }

  clear() {
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.pendingData = null;
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch (_err) {
      // 忽略瀏覽器封鎖 localStorage 的情況
    }
    this.envelope = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      revision: 0,
      updatedAt: new Date().toISOString(),
      data: createEmptySaveData()
    };
  }
}

export const storage = new GameStorage();
export { CURRENT_SCHEMA_VERSION, GRID_SIZE };

window.addEventListener('beforeunload', () => storage.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') storage.flush();
});
