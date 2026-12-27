// Local-First storage layer (RULES.md compliant)
// Schema: { schemaVersion, revision, updatedAt, data }

const STORAGE_KEY = 'tw_cute_snake_save_v1';
const SCHEMA_VERSION = 1;
const MAX_STORAGE_BYTES = 128 * 1024;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const DEFAULT_SETTINGS = {
  headColor: 'matcha',
  accessory: 'none',
  pattern: 'tw_green',
  bgTheme: 'grass',
  foodTheme: 'nightmarket',
  difficulty: 'easy',
  speed: 'slow',
  obstacles: false,
  sound: false,
  vibrate: true,
};

const VALID_ENUMS = {
  headColor: new Set(['matcha', 'sakura', 'milk', 'sky', 'taro', 'coral']),
  accessory: new Set(['none', 'bow', 'sunglasses', 'bear_ears', 'boba_hat', 'crown']),
  pattern: new Set([
    'rainbow', 'sakura_grad', 'mint_cream', 'lavender', 'peach_tea', 'sky_blue',
    'tw_green', 'tw_krait', 'tw_habu', 'tw_tortoise', 'tw_king',
  ]),
  bgTheme: new Set(['dune', 'grass', 'wood', 'checker']),
  foodTheme: new Set(['nightmarket', 'fruit', 'veggie', 'candy', 'mixed']),
  difficulty: new Set(['easy', 'normal', 'hard']),
  speed: new Set(['slow', 'medium', 'fast']),
};

const VALID_TW_SNAKES = new Set(['tw_green', 'tw_krait', 'tw_habu', 'tw_tortoise', 'tw_king']);
const VALID_ACHIEVEMENTS = new Set(['score100', 'fever', 'all5snakes', 'night50', 'score500']);

function hasForbiddenKeys(obj) {
  if (!obj || typeof obj !== 'object') return false;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenKeys(obj[key])) return true;
  }
  return false;
}

function sanitizeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, allowed] of Object.entries(VALID_ENUMS)) {
    if (typeof raw[k] === 'string' && allowed.has(raw[k])) {
      out[k] = raw[k];
    }
  }
  if (typeof raw.obstacles === 'boolean') out.obstacles = raw.obstacles;
  if (typeof raw.sound === 'boolean') out.sound = raw.sound;
  if (typeof raw.vibrate === 'boolean') out.vibrate = raw.vibrate;
  return out;
}

function sanitizePresets(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 16);
    if (!name) continue;
    out.push({ name, settings: sanitizeSettings(item.settings) });
  }
  return out;
}

function sanitizeProgress(raw) {
  const out = {
    achievements: {},
    twSnakesPlayed: [],
    nightMarketEaten: 0,
  };
  if (!raw || typeof raw !== 'object') return out;
  if (raw.achievements && typeof raw.achievements === 'object') {
    for (const id of VALID_ACHIEVEMENTS) {
      if (raw.achievements[id] === true) out.achievements[id] = true;
    }
  }
  if (Array.isArray(raw.twSnakesPlayed)) {
    const seen = new Set();
    for (const s of raw.twSnakesPlayed) {
      if (typeof s === 'string' && VALID_TW_SNAKES.has(s) && !seen.has(s)) {
        seen.add(s);
        out.twSnakesPlayed.push(s);
      }
    }
  }
  if (typeof raw.nightMarketEaten === 'number' && Number.isFinite(raw.nightMarketEaten) && raw.nightMarketEaten >= 0) {
    out.nightMarketEaten = Math.min(1000000, Math.floor(raw.nightMarketEaten));
  }
  return out;
}

function sanitizeLeaderboard(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const row of raw.slice(0, 20)) {
    if (!row || typeof row !== 'object') continue;
    const score = typeof row.score === 'number' && Number.isFinite(row.score) && row.score >= 0
      ? Math.min(1000000, Math.floor(row.score))
      : 0;
    const id = typeof row.id === 'number' && Number.isFinite(row.id) ? row.id : Date.now();
    const snake = typeof row.snake === 'string' ? row.snake.slice(0, 16) : '青竹絲';
    const diff = typeof row.diff === 'string' ? row.diff.slice(0, 8) : '簡單';
    const date = typeof row.date === 'string' ? row.date.slice(0, 12) : '';
    out.push({ id, score, snake, diff, date });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 5);
}

export function createStorage() {
  let state = {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    updatedAt: new Date().toISOString(),
    data: {
      settings: { ...DEFAULT_SETTINGS },
      presets: [],
      progress: {
        achievements: {},
        twSnakesPlayed: [],
        nightMarketEaten: 0,
      },
      leaderboard: [],
    },
  };

  let dirty = false;
  let flushTimer = null;

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw || raw.length > MAX_STORAGE_BYTES) return state.data;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || hasForbiddenKeys(parsed)) {
        return state.data;
      }
      const d = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      state.schemaVersion = SCHEMA_VERSION;
      state.revision = typeof parsed.revision === 'number' && Number.isInteger(parsed.revision) && parsed.revision >= 0
        ? parsed.revision
        : 0;
      state.updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString();
      state.data = {
        settings: sanitizeSettings(d.settings),
        presets: sanitizePresets(d.presets),
        progress: sanitizeProgress(d.progress),
        leaderboard: sanitizeLeaderboard(d.leaderboard),
      };
    } catch {
      // Safe fallback to defaults if corrupted
    }
    return state.data;
  }

  function flush() {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!dirty) return;
    dirty = false;
    try {
      state.revision += 1;
      state.updatedAt = new Date().toISOString();
      const serialized = JSON.stringify(state);
      if (serialized.length <= MAX_STORAGE_BYTES) {
        localStorage.setItem(STORAGE_KEY, serialized);
      }
    } catch {
      // Ignore quota / private browsing errors
    }
  }

  function scheduleSave(immediate = false) {
    dirty = true;
    if (immediate) {
      flush();
      return;
    }
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, 300);
  }

  window.addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });

  return {
    load,
    getData: () => state.data,
    scheduleSave,
    flush,
  };
}
