import { COLOR_PALETTE, INPUT_MODE_HINTS } from '../types/sudoku.js';
import { gameStore } from '../store/gameStore.js';

/**
 * 計算殺手籠子所有合法不重複數字組合
 * @param {number} count 籠子總格數
 * @param {number} targetSum 目標總和
 * @returns {number[][]}
 */
function getKillerCombinations(count, targetSum) {
  /** @type {number[][]} */
  const results = [];

  function dfs(start, chosen, sum) {
    if (chosen.length === count) {
      if (sum === targetSum) results.push(chosen.slice());
      return;
    }
    const rem = count - chosen.length;
    for (let d = start; d <= 9; d++) {
      if (sum + d > targetSum) break;
      // 快速剪枝：後面最小總和與最大總和
      if (9 - d + 1 < rem) break;
      chosen.push(d);
      dfs(d + 1, chosen, sum + d);
      chosen.pop();
    }
  }

  dfs(1, [], 0);
  return results;
}

export class SidePanel {
  /**
   * @param {HTMLElement} keypadContainer
   * @param {HTMLElement} helperContainer
   * @param {HTMLElement} modeHintEl
   */
  constructor(keypadContainer, helperContainer, modeHintEl) {
    this.keypadContainer = keypadContainer;
    this.helperContainer = helperContainer;
    this.modeHintEl = modeHintEl;
  }

  render() {
    this.renderModeButtons();
    this.renderKeypad();
    this.renderVariantHelper();
  }

  renderModeButtons() {
    const mode = gameStore.inputMode;
    this.modeHintEl.textContent = INPUT_MODE_HINTS[mode];

    const buttons = document.querySelectorAll('.mode-btn');
    buttons.forEach((btn) => {
      const btnMode = btn.getAttribute('data-input-mode');
      btn.classList.toggle('is-active', btnMode === mode);
    });

    const shortcuts = gameStore.shortcuts;
    document.querySelectorAll('[data-shortcut-label]').forEach((el) => {
      const key = el.getAttribute('data-shortcut-label');
      if (key && shortcuts[key]) {
        el.textContent = shortcuts[key].toUpperCase();
      }
    });
  }

  renderKeypad() {
    if (gameStore.inputMode === 'color') {
      const s = gameStore.shortcuts;
      const colorKeys = [s.color1, s.color2, s.color3, s.color4, s.color5, s.color6];
      this.keypadContainer.innerHTML = `
        <div class="grid grid-cols-3 gap-2">
          ${COLOR_PALETTE.map(
            (c, i) => `
            <button data-color-id="${c.id}" class="color-swatch-btn flex items-center justify-between px-3 py-2.5 rounded-lg bg-surface-800 hover:bg-surface-700 border border-slate-700 transition">
              <span class="flex items-center gap-2 text-xs font-medium text-slate-200">
                <span class="w-4 h-4 rounded-full border border-white/30" style="background:${c.swatch}"></span>
                ${c.name}
              </span>
              <span class="text-[10px] font-mono text-slate-400">${(colorKeys[i] || '').toUpperCase()}</span>
            </button>
          `
          ).join('')}
        </div>
        <button id="btn-clear-color" class="mt-2 w-full py-2 rounded-lg bg-surface-800 hover:bg-surface-700 border border-slate-700 text-xs text-slate-300 transition">
          清除選取格顏色 (${(s.colorClear || '0').toUpperCase()})
        </button>
      `;

      this.keypadContainer.querySelectorAll('.color-swatch-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-color-id');
          if (id) gameStore.applyColor(id);
        });
      });

      this.keypadContainer.querySelector('#btn-clear-color')?.addEventListener('click', () => {
        gameStore.applyColor(null);
      });
      return;
    }

    const counts = this.getDigitCounts();
    const pending = gameStore.pendingDigit;

    this.keypadContainer.innerHTML = `
      <div class="grid grid-cols-9 gap-1.5">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map((d) => {
            const done = counts[d] >= 9;
            const isPending = pending === d;
            const styleClass = isPending
              ? 'bg-sky-500/25 border-sky-400 text-sky-200 ring-2 ring-sky-400/70'
              : done
              ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/50 text-emerald-300'
              : 'bg-surface-800 hover:bg-surface-700 border-slate-700 text-slate-100';
            return `
          <button data-digit="${d}" class="digit-btn py-2.5 rounded-lg border font-mono text-base sm:text-lg font-bold transition shadow-sm flex items-center justify-center active:scale-[0.96] ${styleClass}">
            ${d}
          </button>
        `;
          })
          .join('')}
      </div>
    `;

    this.keypadContainer.querySelectorAll('.digit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const digit = Number(btn.getAttribute('data-digit'));
        gameStore.inputDigit(digit);
      });
    });
  }

  renderVariantHelper() {
    const puzzle = gameStore.puzzle;
    if (!puzzle) {
      this.helperContainer.innerHTML = `
        <div class="text-xs text-slate-400">正在載入題目...</div>
      `;
      return;
    }

    if (puzzle.mode === 'killer') {
      this.renderKillerCalculator(puzzle);
    } else if (puzzle.mode === 'arrow') {
      this.renderArrowHelper(puzzle);
    } else {
      this.renderClassicProgress();
    }
  }

  /**
   * 殺手數獨：籠子總和組合計算器
   * @param {import('../types/sudoku.js').PuzzleData} puzzle
   */
  renderKillerCalculator(puzzle) {
    const activeIdx = gameStore.primaryCell ?? Array.from(gameStore.selected)[0] ?? null;
    const cage = activeIdx !== null ? puzzle.cages.find((c) => c.cells.includes(activeIdx)) : null;

    if (!cage) {
      this.helperContainer.innerHTML = `
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400">殺手籠子組合計算器</h3>
        </div>
        <p class="text-xs text-slate-400">點選任一殺手籠子格子，即可在此查看所有不重複數字組合、劃掉排除並一鍵填入筆記。</p>
      `;
      return;
    }

    const allCombos = getKillerCombinations(cage.cells.length, cage.sum);
    const eliminatedSet = gameStore.eliminatedCombos[cage.id] || new Set();

    // 過濾出目前籠內已填數字（供提示參考）
    const placedDigits = cage.cells
      .map((idx) => gameStore.cells[idx].value)
      .filter((v) => v !== 0);

    const remainingDigitsSet = new Set();
    for (const combo of allCombos) {
      const key = combo.join('');
      const hasAllPlaced = placedDigits.every((d) => combo.includes(d));
      if (!eliminatedSet.has(key) && hasAllPlaced) {
        for (const d of combo) {
          if (!placedDigits.includes(d)) remainingDigitsSet.add(d);
        }
      }
    }
    const remainingDigits = Array.from(remainingDigitsSet).sort((a, b) => a - b);

    this.helperContainer.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <div>
          <h3 class="text-xs font-semibold uppercase tracking-wider text-sky-300">殺手籠子組合計算器</h3>
          <p class="text-[11px] text-slate-400 mt-0.5">${cage.cells.length} 格 · 目標總和 <span class="font-mono font-bold text-white">${cage.sum}</span>（點擊組合可劃掉排除）</p>
        </div>
        <button id="btn-select-cage" class="px-2.5 py-1 rounded bg-surface-800 hover:bg-surface-700 border border-slate-700 text-[11px] text-slate-200 transition">
          全選此籠
        </button>
      </div>

      <div class="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1" id="killer-combo-list">
        ${allCombos
          .map((combo) => {
            const key = combo.join('');
            const isElim = eliminatedSet.has(key);
            const conflictPlaced = !placedDigits.every((d) => combo.includes(d));
            return `
              <button data-combo-key="${key}" class="combo-chip px-2.5 py-1 rounded-md font-mono text-xs border transition ${
              isElim || conflictPlaced
                ? 'bg-surface-950/60 border-slate-800 text-slate-500 line-through opacity-55'
                : 'bg-surface-800 hover:bg-surface-700 border-slate-600 text-slate-100'
            }">
                ${combo.join(' · ')}
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
        <div class="text-xs text-slate-300">
          剩餘候選：<span class="font-mono font-bold text-sky-300">${remainingDigits.length > 0 ? remainingDigits.join(' ') : '無'}</span>
        </div>
        <button id="btn-fill-cage-notes" ${remainingDigits.length === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-semibold text-xs transition">
          一鍵填入籠子筆記
        </button>
      </div>
    `;

    this.helperContainer.querySelector('#btn-select-cage')?.addEventListener('click', () => {
      gameStore.setSelection(cage.cells, cage.cells[0]);
    });

    this.helperContainer.querySelectorAll('.combo-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-combo-key');
        if (key) gameStore.toggleComboEliminated(cage.id, key);
      });
    });

    this.helperContainer.querySelector('#btn-fill-cage-notes')?.addEventListener('click', () => {
      gameStore.fillCageCandidates(cage.id, remainingDigits);
    });
  }

  /**
   * 箭頭數獨：即時計算箭身總和與選取整條箭頭
   * @param {import('../types/sudoku.js').PuzzleData} puzzle
   */
  renderArrowHelper(puzzle) {
    const activeIdx = gameStore.primaryCell ?? Array.from(gameStore.selected)[0] ?? null;
    const arrow =
      puzzle.arrows.find((a) => a.id === gameStore.selectedArrowId) ||
      (activeIdx !== null
        ? puzzle.arrows.find((a) => a.bulb === activeIdx || a.shaft.includes(activeIdx))
        : null);

    const remainingHtml = this.getRemainingDigitsHtml();

    if (!arrow) {
      this.helperContainer.innerHTML = `
        <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">箭頭路徑檢視器</h3>
        <p class="text-xs text-slate-400 mb-4">點擊棋盤上的任一條箭頭路徑或圓圈格，即可自動全選整條箭頭並即時計算箭身總和（箭身數字可重複）。</p>
        <div class="pt-3 border-t border-slate-800">${remainingHtml}</div>
      `;
      return;
    }

    const bulbVal = gameStore.cells[arrow.bulb].value;
    let shaftSum = 0;
    let emptyShaft = 0;
    const shaftVals = arrow.shaft.map((idx) => {
      const v = gameStore.cells[idx].value;
      if (v === 0) {
        emptyShaft++;
        return '_';
      }
      shaftSum += v;
      return String(v);
    });

    const minTotal = shaftSum + emptyShaft;
    const maxTotal = shaftSum + emptyShaft * 9;

    this.helperContainer.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-sky-300">箭頭路徑檢視器</h3>
        <button id="btn-select-arrow" class="px-2.5 py-1 rounded bg-surface-800 hover:bg-surface-700 border border-slate-700 text-[11px] text-slate-200 transition">
          全選整條箭頭
        </button>
      </div>
      <div class="grid grid-cols-2 gap-2 text-xs">
        <div class="bg-surface-800/80 border border-slate-700/80 rounded-lg p-2.5">
          <div class="text-slate-400 text-[11px]">圓圈目標值</div>
          <div class="font-mono text-lg font-bold text-white mt-0.5">${bulbVal || '?'}</div>
        </div>
        <div class="bg-surface-800/80 border border-slate-700/80 rounded-lg p-2.5">
          <div class="text-slate-400 text-[11px]">目前箭身總和</div>
          <div class="font-mono text-lg font-bold text-sky-300 mt-0.5">${shaftSum} <span class="text-xs font-normal text-slate-400">(剩 ${emptyShaft} 格)</span></div>
        </div>
      </div>
      <div class="mt-2.5 text-xs text-slate-300 font-mono bg-surface-950/60 border border-slate-800 rounded-lg px-3 py-2">
        箭身：[${shaftVals.join(' + ')}] · 總和範圍：${minTotal} ~ ${Math.min(9, maxTotal)}
      </div>
      <div class="mt-4 pt-3 border-t border-slate-800">${remainingHtml}</div>
    `;

    this.helperContainer.querySelector('#btn-select-arrow')?.addEventListener('click', () => {
      gameStore.setSelection([arrow.bulb, ...arrow.shaft], arrow.bulb, arrow.id);
    });
  }

  getDigitCounts() {
    const counts = new Array(10).fill(0);
    for (const c of gameStore.cells) {
      if (c.value >= 1 && c.value <= 9) counts[c.value]++;
    }
    return counts;
  }

  /**
   * 產生 1–9 剩餘可填數量計數器 HTML（經典與箭頭模式共用）
   */
  getRemainingDigitsHtml() {
    const counts = this.getDigitCounts();

    return `
      <div class="grid grid-cols-9 gap-1.5">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
          .map((d) => {
            const remaining = Math.max(0, 9 - counts[d]);
            const done = remaining === 0;
            return `
              <div class="flex flex-col items-center py-1.5 rounded-lg border transition ${
                done
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-surface-800/70 border-slate-700/70 text-slate-200'
              }" title="數字 ${d}：剩餘 ${remaining} 格">
                <span class="font-mono text-xs font-bold">${d}</span>
                <span class="text-[10px] font-mono ${done ? 'text-emerald-300 font-bold' : 'text-sky-300'}">${done ? '✓' : remaining}</span>
              </div>
            `;
          })
          .join('')}
      </div>
      <h3 class="text-xs font-semibold uppercase tracking-wider text-slate-400 mt-2.5 text-center sm:text-left">剩餘可填數字計數 (1–9)</h3>
    `;
  }

  /**
   * 經典數獨：顯示盤面剩餘數字計數器
   */
  renderClassicProgress() {
    this.helperContainer.innerHTML = this.getRemainingDigitsHtml();
  }
}
