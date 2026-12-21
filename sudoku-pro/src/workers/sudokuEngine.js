// 核心數獨生成與統一唯一解驗證引擎（Bitmask + MRV 剪枝）

const ALL_MASK = 0x1ff; // 9 bits: 1..9

const CELL_BOX = new Uint8Array(81);
const CELL_ROW = new Uint8Array(81);
const CELL_COL = new Uint8Array(81);

for (let i = 0; i < 81; i++) {
  const r = Math.floor(i / 9);
  const c = i % 9;
  CELL_ROW[i] = r;
  CELL_COL[i] = c;
  CELL_BOX[i] = Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

const BIT_COUNT = new Uint8Array(512);
for (let m = 0; m < 512; m++) {
  let count = 0;
  let x = m;
  while (x) {
    x &= x - 1;
    count++;
  }
  BIT_COUNT[m] = count;
}

let currentRandom = Math.random;

/**
 * Mulberry32 可重現隨機數產生器
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(currentRandom() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * 1. Bitmask 加速隨機回溯生成合法 9x9 終盤
 * @returns {number[]}
 */
export function generateSolvedGrid() {
  const grid = new Array(81).fill(0);
  const rowMask = new Uint16Array(9);
  const colMask = new Uint16Array(9);
  const boxMask = new Uint16Array(9);

  function backtrack(idx) {
    if (idx === 81) return true;
    const r = CELL_ROW[idx];
    const c = CELL_COL[idx];
    const b = CELL_BOX[idx];

    const used = rowMask[r] | colMask[c] | boxMask[b];
    const avail = ALL_MASK & ~used;
    if (avail === 0) return false;

    const digits = [];
    for (let d = 1; d <= 9; d++) {
      if (avail & (1 << (d - 1))) digits.push(d);
    }
    shuffleArray(digits);

    for (const d of digits) {
      const bit = 1 << (d - 1);
      grid[idx] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;

      if (backtrack(idx + 1)) return true;

      grid[idx] = 0;
      rowMask[r] &= ~bit;
      colMask[c] &= ~bit;
      boxMask[b] &= ~bit;
    }
    return false;
  }

  backtrack(0);
  return grid;
}

/**
 * 2. 統一唯一解驗證器 (MRV 啟發式 + 行列宮 + 殺手籠子 + 箭頭總和)
 * @param {number[]} initialGrid
 * @param {{ cages?: import('../types/sudoku.js').KillerCage[], arrows?: import('../types/sudoku.js').ArrowPath[] }} [constraints]
 * @param {number} [limit=2]
 * @param {number} [maxNodes=250000]
 * @returns {{ count: number, aborted: boolean }}
 */
export function countSolutions(initialGrid, constraints = {}, limit = 2, maxNodes = 250000) {
  const cages = constraints.cages || [];
  const arrows = constraints.arrows || [];

  const grid = initialGrid.slice();
  const rowMask = new Uint16Array(9);
  const colMask = new Uint16Array(9);
  const boxMask = new Uint16Array(9);

  // 殺手籠子追蹤
  const cellToCage = new Int16Array(81).fill(-1);
  const cageUsedMask = new Uint16Array(cages.length);
  const cageCurrentSum = new Int16Array(cages.length);
  const cageEmptyCount = new Int16Array(cages.length);

  for (let ci = 0; ci < cages.length; ci++) {
    const cage = cages[ci];
    cageEmptyCount[ci] = cage.cells.length;
    for (const idx of cage.cells) {
      cellToCage[idx] = ci;
    }
  }

  // 箭頭追蹤：一個格子可能同時屬於多條箭頭（bulb 或 shaft）
  /** @type {number[][]} */
  const cellToArrows = Array.from({ length: 81 }, () => []);
  const arrowShaftSum = new Int16Array(arrows.length);
  const arrowShaftEmpty = new Int16Array(arrows.length);

  for (let ai = 0; ai < arrows.length; ai++) {
    const arrow = arrows[ai];
    cellToArrows[arrow.bulb].push(ai);
    arrowShaftEmpty[ai] = arrow.shaft.length;
    for (const sIdx of arrow.shaft) {
      cellToArrows[sIdx].push(ai);
    }
  }

  // 初始化已知數字
  for (let i = 0; i < 81; i++) {
    const val = grid[i];
    if (val === 0) continue;
    const bit = 1 << (val - 1);
    const r = CELL_ROW[i];
    const c = CELL_COL[i];
    const b = CELL_BOX[i];

    if ((rowMask[r] | colMask[c] | boxMask[b]) & bit) {
      return { count: 0, aborted: false };
    }
    rowMask[r] |= bit;
    colMask[c] |= bit;
    boxMask[b] |= bit;

    const ci = cellToCage[i];
    if (ci !== -1) {
      if (cageUsedMask[ci] & bit) return { count: 0, aborted: false };
      cageUsedMask[ci] |= bit;
      cageCurrentSum[ci] += val;
      cageEmptyCount[ci] -= 1;
    }

    for (const ai of cellToArrows[i]) {
      const arrow = arrows[ai];
      if (arrow.bulb !== i) {
        arrowShaftSum[ai] += val;
        arrowShaftEmpty[ai] -= 1;
      }
    }
  }

  // 預先檢查箭頭一致性
  for (let ai = 0; ai < arrows.length; ai++) {
    const bulbVal = grid[arrows[ai].bulb];
    if (bulbVal !== 0) {
      const minPossible = arrowShaftSum[ai] + arrowShaftEmpty[ai] * 1;
      const maxPossible = arrowShaftSum[ai] + arrowShaftEmpty[ai] * 9;
      if (bulbVal < minPossible || bulbVal > maxPossible) {
        return { count: 0, aborted: false };
      }
    }
  }

  let solutions = 0;
  let nodes = 0;
  let aborted = false;

  // 計算最小/最大 N 個不同數字總和的快速輔助
  function minUniqueSum(availMask, count) {
    let sum = 0;
    let found = 0;
    for (let d = 1; d <= 9 && found < count; d++) {
      if (availMask & (1 << (d - 1))) {
        sum += d;
        found++;
      }
    }
    return found === count ? sum : 999;
  }

  function maxUniqueSum(availMask, count) {
    let sum = 0;
    let found = 0;
    for (let d = 9; d >= 1 && found < count; d--) {
      if (availMask & (1 << (d - 1))) {
        sum += d;
        found++;
      }
    }
    return found === count ? sum : -1;
  }

  function getValidMask(idx) {
    const r = CELL_ROW[idx];
    const c = CELL_COL[idx];
    const b = CELL_BOX[idx];
    let mask = ALL_MASK & ~(rowMask[r] | colMask[c] | boxMask[b]);
    if (mask === 0) return 0;

    // 殺手籠子剪枝
    const ci = cellToCage[idx];
    if (ci !== -1) {
      mask &= ~cageUsedMask[ci];
      if (mask === 0) return 0;
      const remEmpty = cageEmptyCount[ci] - 1;
      const targetRem = cages[ci].sum - cageCurrentSum[ci];
      if (remEmpty === 0) {
        if (targetRem < 1 || targetRem > 9 || !(mask & (1 << (targetRem - 1)))) {
          return 0;
        }
        mask = 1 << (targetRem - 1);
      } else {
        let filtered = 0;
        for (let d = 1; d <= 9; d++) {
          const bit = 1 << (d - 1);
          if (!(mask & bit)) continue;
          const afterMask = (ALL_MASK & ~cageUsedMask[ci]) & ~bit;
          const need = targetRem - d;
          if (need >= minUniqueSum(afterMask, remEmpty) && need <= maxUniqueSum(afterMask, remEmpty)) {
            filtered |= bit;
          }
        }
        mask = filtered;
        if (mask === 0) return 0;
      }
    }

    // 箭頭約束剪枝
    const arrowList = cellToArrows[idx];
    if (arrowList.length > 0) {
      let filtered = 0;
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1);
        if (!(mask & bit)) continue;
        let ok = true;
        for (const ai of arrowList) {
          const arrow = arrows[ai];
          if (arrow.bulb === idx) {
            const minS = arrowShaftSum[ai] + arrowShaftEmpty[ai];
            const maxS = arrowShaftSum[ai] + arrowShaftEmpty[ai] * 9;
            if (d < minS || d > maxS) {
              ok = false;
              break;
            }
          } else {
            const newSum = arrowShaftSum[ai] + d;
            const remEmpty = arrowShaftEmpty[ai] - 1;
            const minTotal = newSum + remEmpty;
            const maxTotal = newSum + remEmpty * 9;
            const bulbVal = grid[arrow.bulb];
            if (bulbVal !== 0) {
              if (bulbVal < minTotal || bulbVal > maxTotal) {
                ok = false;
                break;
              }
            } else {
              if (minTotal > 9 || maxTotal < 1) {
                ok = false;
                break;
              }
            }
          }
        }
        if (ok) filtered |= bit;
      }
      mask = filtered;
    }

    return mask;
  }

  function solve() {
    if (aborted || solutions >= limit) return;
    nodes++;
    if (nodes > maxNodes) {
      aborted = true;
      return;
    }

    // MRV: 尋找候選數最少的空格
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0) continue;
      const m = getValidMask(i);
      const cnt = BIT_COUNT[m];
      if (cnt === 0) return; // 死路，立即剪枝
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = m;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      return;
    }

    const r = CELL_ROW[bestIdx];
    const c = CELL_COL[bestIdx];
    const b = CELL_BOX[bestIdx];
    const ci = cellToCage[bestIdx];
    const arrowList = cellToArrows[bestIdx];

    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1);
      if (!(bestMask & bit)) continue;

      // 放置數字
      grid[bestIdx] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
      if (ci !== -1) {
        cageUsedMask[ci] |= bit;
        cageCurrentSum[ci] += d;
        cageEmptyCount[ci] -= 1;
      }
      for (const ai of arrowList) {
        if (arrows[ai].bulb !== bestIdx) {
          arrowShaftSum[ai] += d;
          arrowShaftEmpty[ai] -= 1;
        }
      }

      solve();

      // 還原
      grid[bestIdx] = 0;
      rowMask[r] &= ~bit;
      colMask[c] &= ~bit;
      boxMask[b] &= ~bit;
      if (ci !== -1) {
        cageUsedMask[ci] &= ~bit;
        cageCurrentSum[ci] -= d;
        cageEmptyCount[ci] += 1;
      }
      for (const ai of arrowList) {
        if (arrows[ai].bulb !== bestIdx) {
          arrowShaftSum[ai] -= d;
          arrowShaftEmpty[ai] += 1;
        }
      }

      if (solutions >= limit || aborted) return;
    }
  }

  solve();
  return { count: solutions, aborted };
}

/**
 * 3A. 經典數獨出題
 * @param {import('../types/sudoku.js').Difficulty} difficulty
 * @returns {import('../types/sudoku.js').PuzzleData}
 */
export function generateClassicPuzzle(difficulty) {
  const solution = generateSolvedGrid();
  const givens = solution.slice();

  const targetCluesMap = {
    easy: 38,
    medium: 31,
    hard: 26,
    master: 22,
  };
  const targetClues = targetCluesMap[difficulty] ?? 30;
  let currentClues = 81;

  const indices = shuffleArray(Array.from({ length: 81 }, (_, i) => i));
  for (const idx of indices) {
    if (currentClues <= targetClues) break;
    const backup = givens[idx];
    givens[idx] = 0;
    const { count, aborted } = countSolutions(givens, {}, 2, 120000);
    if (!aborted && count === 1) {
      currentClues--;
    } else {
      givens[idx] = backup;
    }
  }

  return {
    mode: 'classic',
    difficulty,
    givens,
    solution,
    cages: [],
    arrows: [],
  };
}

function getOrthogonalNeighbors(idx) {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const res = [];
  if (r > 0) res.push((r - 1) * 9 + c);
  if (r < 8) res.push((r + 1) * 9 + c);
  if (c > 0) res.push(r * 9 + (c - 1));
  if (c < 8) res.push(r * 9 + (c + 1));
  return res;
}

/**
 * 3B. 殺手數獨出題（零提示數字 / 全空盤模式）
 * 透過隨機漫步切割 1~4 格不相鄰重複數字的籠子，確保 countSolutions === 1
 * @param {import('../types/sudoku.js').Difficulty} difficulty
 * @returns {import('../types/sudoku.js').PuzzleData}
 */
export function generateKillerPuzzle(difficulty) {
  const maxSizeByDiff = {
    easy: 3,
    medium: 4,
    hard: 4,
    master: 4,
  };
  const maxCageSize = maxSizeByDiff[difficulty] ?? 4;
  const preferSingleProb = difficulty === 'easy' ? 0.16 : difficulty === 'medium' ? 0.08 : 0.03;

  for (let attempt = 0; attempt < 30; attempt++) {
    const solution = generateSolvedGrid();
    const visited = new Uint8Array(81);
    /** @type {import('../types/sudoku.js').KillerCage[]} */
    const cages = [];

    const order = shuffleArray(Array.from({ length: 81 }, (_, i) => i));

    for (const startIdx of order) {
      if (visited[startIdx]) continue;
      visited[startIdx] = 1;
      const cageCells = [startIdx];
      const usedDigits = new Set([solution[startIdx]]);

      // 決定目標籠子大小 (1~4)
      let targetSize = 1;
      if (currentRandom() >= preferSingleProb) {
        targetSize = 2 + Math.floor(currentRandom() * (maxCageSize - 1));
      }

      // 隨機漫步擴展籠子，確保籠內數字不重複
      while (cageCells.length < targetSize) {
        const candidates = [];
        for (const cell of cageCells) {
          for (const nb of getOrthogonalNeighbors(cell)) {
            if (!visited[nb] && !usedDigits.has(solution[nb]) && !candidates.includes(nb)) {
              candidates.push(nb);
            }
          }
        }
        if (candidates.length === 0) break;
        const pick = candidates[Math.floor(currentRandom() * candidates.length)];
        visited[pick] = 1;
        cageCells.push(pick);
        usedDigits.add(solution[pick]);
      }

      cageCells.sort((a, b) => a - b);
      const sum = cageCells.reduce((acc, idx) => acc + solution[idx], 0);
      cages.push({
        id: `cage-${cages.length}`,
        cells: cageCells,
        sum,
      });
    }

    const emptyGrid = new Array(81).fill(0);
    const { count, aborted } = countSolutions(emptyGrid, { cages }, 2, 180000);
    if (!aborted && count === 1) {
      return {
        mode: 'killer',
        difficulty,
        givens: emptyGrid,
        solution,
        cages,
        arrows: [],
      };
    }
  }

  // 保底：若極端情況下全空盤重試超過上限，拆分一個大籠子為單格直到唯一解
  const solution = generateSolvedGrid();
  const emptyGrid = new Array(81).fill(0);
  const cages = solution.map((val, idx) => ({
    id: `cage-${idx}`,
    cells: [idx],
    sum: val,
  }));

  return {
    mode: 'killer',
    difficulty,
    givens: emptyGrid,
    solution,
    cages,
    arrows: [],
  };
}

function getAll8Neighbors(idx) {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const res = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
        res.push(nr * 9 + nc);
      }
    }
  }
  return res;
}

/**
 * 3C. 箭頭數獨出題
 * 從終盤搜尋「某格數字 === 相鄰路徑總和（箭身數字可重複）」的幾何路徑，再搭配挖空並驗證唯一解
 * @param {import('../types/sudoku.js').Difficulty} difficulty
 * @returns {import('../types/sudoku.js').PuzzleData}
 */
export function generateArrowPuzzle(difficulty) {
  const solution = generateSolvedGrid();
  const usedInArrow = new Uint8Array(81);
  /** @type {import('../types/sudoku.js').ArrowPath[]} */
  const arrows = [];

  const targetArrows = difficulty === 'easy' ? 7 : difficulty === 'medium' ? 9 : 11;
  const bulbCandidates = shuffleArray(
    Array.from({ length: 81 }, (_, i) => i).filter((i) => solution[i] >= 3)
  );

  for (const bulb of bulbCandidates) {
    if (arrows.length >= targetArrows) break;
    if (usedInArrow[bulb]) continue;

    const targetSum = solution[bulb];
    let foundPath = null;

    // DFS 搜尋長度 2..4 的不重疊幾何路徑
    function searchPath(curr, path, currentSum) {
      if (foundPath) return;
      if (path.length >= 2 && currentSum === targetSum) {
        foundPath = path.slice();
        return;
      }
      if (path.length >= 4 || currentSum >= targetSum) return;

      const neighbors = shuffleArray(getAll8Neighbors(curr));
      for (const nb of neighbors) {
        if (nb === bulb || usedInArrow[nb] || path.includes(nb)) continue;
        const nextSum = currentSum + solution[nb];
        if (nextSum <= targetSum) {
          path.push(nb);
          searchPath(nb, path, nextSum);
          path.pop();
          if (foundPath) return;
        }
      }
    }

    searchPath(bulb, [], 0);
    if (foundPath) {
      usedInArrow[bulb] = 1;
      for (const idx of foundPath) usedInArrow[idx] = 1;
      arrows.push({
        id: `arrow-${arrows.length}`,
        bulb,
        shaft: foundPath,
      });
    }
  }

  // 依據難度挖空，並以統一唯一解驗證器確認 countSolutions === 1
  const givens = solution.slice();
  const targetCluesMap = {
    easy: 24,
    medium: 18,
    hard: 12,
    master: 6,
  };
  const targetClues = targetCluesMap[difficulty] ?? 16;
  let currentClues = 81;

  const indices = shuffleArray(Array.from({ length: 81 }, (_, i) => i));
  for (const idx of indices) {
    if (currentClues <= targetClues) break;
    const backup = givens[idx];
    givens[idx] = 0;
    const { count, aborted } = countSolutions(givens, { arrows }, 2, 120000);
    if (!aborted && count === 1) {
      currentClues--;
    } else {
      givens[idx] = backup;
    }
  }

  return {
    mode: 'arrow',
    difficulty,
    givens,
    solution,
    cages: [],
    arrows,
  };
}

const CODE_MODE = { classic: 'C', killer: 'K', arrow: 'A' };
const CODE_DIFF = { easy: 'E', medium: 'M', hard: 'H', master: 'X' };

/**
 * 依據指定種子碼生成可重現的數獨題目並附上題號 (如 C-M-482913)
 * @param {import('../types/sudoku.js').GameMode} mode
 * @param {import('../types/sudoku.js').Difficulty} difficulty
 * @param {number} [seed]
 * @returns {import('../types/sudoku.js').PuzzleData & { code: string }}
 */
export function generatePuzzleWithSeed(mode, difficulty, seed) {
  const actualSeed =
    typeof seed === 'number' && Number.isFinite(seed) && seed > 0
      ? Math.floor(seed)
      : 100000 + Math.floor(Math.random() * 900000);

  const prevRandom = currentRandom;
  currentRandom = createSeededRng(actualSeed);
  try {
    let puzzle;
    if (mode === 'killer') {
      puzzle = generateKillerPuzzle(difficulty);
    } else if (mode === 'arrow') {
      puzzle = generateArrowPuzzle(difficulty);
    } else {
      puzzle = generateClassicPuzzle(difficulty);
    }
    const m = CODE_MODE[mode] || 'C';
    const d = CODE_DIFF[difficulty] || 'M';
    return {
      ...puzzle,
      code: `${m}-${d}-${actualSeed}`,
    };
  } finally {
    currentRandom = prevRandom;
  }
}
