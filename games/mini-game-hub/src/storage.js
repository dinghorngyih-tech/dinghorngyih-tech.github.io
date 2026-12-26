/**
 * 獨立存檔管理層 (Local-First Storage Adapter) — 西洋棋專用
 * ------------------------------------------------------------
 * - 統一存檔格式：schemaVersion / revision / updatedAt / data
 * - 未來串接 Firebase Auth / Firestore 時，只需實作相同介面並指向
 *   `users/{uid}/saves/slot1` 即可無縫切換。
 */
const root = globalThis;

const STORAGE_KEY = 'chess_3d_save_v1';
const SCHEMA_VERSION = 1;
const VALID_THEMES = new Set(['light', 'dark']);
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

function safeIsoString(val) {
  if (typeof val !== 'string') return new Date().toISOString();
  const ts = Date.parse(val);
  if (Number.isNaN(ts)) return new Date().toISOString();
  return new Date(ts).toISOString();
}

function createDefaultData() {
  return {
    theme: 'light',
    chess: {
      mode: 'ai',
      difficulty: 2,
      winsWhite: 0,
      winsBlack: 0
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

  const d = raw.data;
  const rawChess = isPlainObject(d.chess) ? d.chess : {};

  return {
    ok: true,
    recovered: false,
    reason: '',
    envelope: {
      schemaVersion: SCHEMA_VERSION,
      revision: clampInt(raw.revision, 0, Number.MAX_SAFE_INTEGER - 1, 0),
      updatedAt: safeIsoString(raw.updatedAt),
      data: {
        theme: VALID_THEMES.has(d.theme) ? d.theme : 'light',
        chess: {
          mode: VALID_CHESS_MODES.has(rawChess.mode) ? rawChess.mode : 'ai',
          difficulty: VALID_CHESS_DIFF.has(rawChess.difficulty) ? rawChess.difficulty : 2,
          winsWhite: clampInt(rawChess.winsWhite, 0, 1000000, 0),
          winsBlack: clampInt(rawChess.winsBlack, 0, 1000000, 0)
        }
      }
    }
  };
}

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

    if (rawText.length > 256 * 1024) {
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
    if (this.timerId !== null) root.clearTimeout(this.timerId);
    this.timerId = root.setTimeout(() => this.flush(), this.debounceMs);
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
      return this.adapter.writeRaw(JSON.stringify(this.envelope));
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
    if (typeof jsonText !== 'string' || jsonText.length === 0 || jsonText.length > 256 * 1024) {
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
    return { ok: true, message: '存檔匯入成功，已套用最新戰績與設定。' };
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

const manager = new StorageManager(new LocalStorageAdapter(STORAGE_KEY), 300);

if (typeof root.addEventListener === 'function') {
  root.addEventListener('beforeunload', () => manager.flush());
  if (root.document && typeof root.document.addEventListener === 'function') {
    root.document.addEventListener('visibilitychange', () => {
      if (root.document.visibilityState === 'hidden') manager.flush();
    });
  }
}

export const storage = manager;
export { SCHEMA_VERSION, validateEnvelope };
