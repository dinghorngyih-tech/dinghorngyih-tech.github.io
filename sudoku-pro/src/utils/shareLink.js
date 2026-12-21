const MODE_TO_SHORT = { classic: 'c', killer: 'k', arrow: 'a' };
const SHORT_TO_MODE = { c: 'classic', k: 'killer', a: 'arrow' };

const DIFF_TO_SHORT = { easy: 'e', medium: 'm', hard: 'h', master: 'x' };
const SHORT_TO_DIFF = { e: 'easy', m: 'medium', h: 'hard', x: 'master' };

/**
 * 解析使用者輸入的題號（例如 C-M-482913、km123456、A-X-998877）
 * @param {string} rawCode
 * @returns {{ mode: import('../types/sudoku.js').GameMode, difficulty: import('../types/sudoku.js').Difficulty, seed: number, normalized: string } | null}
 */
export function parsePuzzleCode(rawCode) {
  if (!rawCode || typeof rawCode !== 'string') return null;
  const cleaned = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = /^([CKA])([EMHX])(\d{1,9})$/.exec(cleaned);
  if (!match) return null;

  const mode = SHORT_TO_MODE[match[1].toLowerCase()];
  const difficulty = SHORT_TO_DIFF[match[2].toLowerCase()];
  const seed = Number(match[3]);
  if (!mode || !difficulty || !Number.isFinite(seed) || seed <= 0) return null;

  return {
    mode,
    difficulty,
    seed,
    normalized: `${match[1]}-${match[2]}-${seed}`,
  };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * 將 PuzzleData 編碼為精簡的 Base64URL 字串
 * @param {import('../types/sudoku.js').PuzzleData} puzzle
 * @returns {string}
 */
export function encodePuzzleToHash(puzzle) {
  const compact = {
    m: MODE_TO_SHORT[puzzle.mode] || 'c',
    d: DIFF_TO_SHORT[puzzle.difficulty] || 'm',
    s: puzzle.solution.join(''),
  };

  if (puzzle.mode !== 'killer') {
    compact.g = puzzle.givens.join('');
  }
  if (puzzle.mode === 'killer' && puzzle.cages.length > 0) {
    compact.c = puzzle.cages.map((cage) => [cage.sum, ...cage.cells]);
  }
  if (puzzle.mode === 'arrow' && puzzle.arrows.length > 0) {
    compact.a = puzzle.arrows.map((arrow) => [arrow.bulb, ...arrow.shaft]);
  }

  return toBase64Url(JSON.stringify(compact));
}

/**
 * 從 URL Hash (#p=...) 解碼還原 PuzzleData
 * @param {string} hash
 * @returns {import('../types/sudoku.js').PuzzleData | null}
 */
export function decodePuzzleFromHash(hash) {
  try {
    if (!hash || !hash.startsWith('#p=')) return null;
    const encoded = hash.slice(3).trim();
    if (!encoded) return null;

    const json = fromBase64Url(encoded);
    const data = JSON.parse(json);

    const mode = SHORT_TO_MODE[data.m];
    const difficulty = SHORT_TO_DIFF[data.d] || 'medium';
    if (!mode || typeof data.s !== 'string' || data.s.length !== 81) return null;

    const solution = data.s.split('').map(Number);
    if (solution.some((n) => Number.isNaN(n) || n < 1 || n > 9)) return null;

    let givens;
    if (mode === 'killer') {
      givens = new Array(81).fill(0);
    } else {
      if (typeof data.g !== 'string' || data.g.length !== 81) return null;
      givens = data.g.split('').map(Number);
      if (givens.some((n) => Number.isNaN(n) || n < 0 || n > 9)) return null;
    }

    const cages = Array.isArray(data.c)
      ? data.c.map((arr, idx) => ({
          id: `cage-${idx}`,
          cells: arr.slice(1).map(Number),
          sum: Number(arr[0]),
        }))
      : [];

    const arrows = Array.isArray(data.a)
      ? data.a.map((arr, idx) => ({
          id: `arrow-${idx}`,
          bulb: Number(arr[0]),
          shaft: arr.slice(1).map(Number),
        }))
      : [];

    return {
      mode,
      difficulty,
      givens,
      solution,
      cages,
      arrows,
    };
  } catch {
    return null;
  }
}
