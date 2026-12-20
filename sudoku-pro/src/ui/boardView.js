import { COLOR_PALETTE } from '../types/sudoku.js';
import { gameStore } from '../store/gameStore.js';

const COLOR_MAP = Object.fromEntries(COLOR_PALETTE.map((c) => [c.id, c.bg]));

export class BoardView {
  /**
   * @param {HTMLElement} gridEl
   * @param {HTMLElement} selectionInfoEl
   */
  constructor(gridEl, selectionInfoEl) {
    this.gridEl = gridEl;
    this.selectionInfoEl = selectionInfoEl;
    /** @type {HTMLElement[]} */
    this.cellEls = [];
    this.isDragging = false;
    this.dragMoved = false;

    this.initGrid();
    this.bindEvents();
  }

  initGrid() {
    this.gridEl.innerHTML = '';
    this.cellEls = [];
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9);
      const c = i % 9;
      const cell = document.createElement('div');
      cell.className = 'sudoku-cell bg-white';
      cell.dataset.index = String(i);
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      this.gridEl.appendChild(cell);
      this.cellEls.push(cell);
    }
  }

  bindEvents() {
    let longPressTimer = null;
    const clearLongPress = () => {
      if (longPressTimer !== null) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    this.gridEl.addEventListener('pointerdown', (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      const cellEl = target.closest('.sudoku-cell');
      if (!cellEl) return;

      e.preventDefault();
      clearLongPress();
      const idx = Number(cellEl.getAttribute('data-index'));
      const isMulti = e.shiftKey || e.ctrlKey || e.metaKey;
      this.isDragging = true;
      this.dragMoved = false;

      if (isMulti) {
        gameStore.selectCell(idx, 'toggle');
      } else {
        gameStore.selectCell(idx, 'replace');
        longPressTimer = setTimeout(() => {
          if (!this.dragMoved && this.isDragging) {
            gameStore.selectAllMatching(idx);
            this.isDragging = false;
          }
          longPressTimer = null;
        }, 420);
      }
    });

    this.gridEl.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cellEl = el?.closest('.sudoku-cell');
      if (!cellEl) return;

      const idx = Number(cellEl.getAttribute('data-index'));
      if (!gameStore.selected.has(idx)) {
        this.dragMoved = true;
        clearLongPress();
        gameStore.selectCell(idx, 'add');
      }
    });

    const stopDrag = () => {
      clearLongPress();
      this.isDragging = false;
    };
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
  }

  render() {
    const { cells, selected, primaryCell, errorCells, puzzle } = gameStore;
    const isKiller = puzzle?.mode === 'killer';

    this.gridEl.classList.toggle('mode-killer', isKiller);

    const primaryVal =
      primaryCell !== null && cells[primaryCell]?.value !== 0 ? cells[primaryCell].value : 0;

    for (let i = 0; i < 81; i++) {
      const el = this.cellEls[i];
      const cell = cells[i];

      el.classList.toggle('is-selected', selected.has(i));
      el.classList.toggle('is-primary', primaryCell === i);
      el.classList.toggle('is-error', errorCells.has(i));
      el.classList.toggle('is-same-digit', primaryVal !== 0 && cell.value === primaryVal && !selected.has(i));

      el.style.backgroundColor = cell.color && COLOR_MAP[cell.color] ? COLOR_MAP[cell.color] : '';

      if (cell.value !== 0) {
        el.innerHTML = `<div class="cell-normal ${cell.given ? 'is-given' : 'is-user'}">${cell.value}</div>`;
      } else {
        let html = '';
        if (cell.corner.length > 0) {
          // 將角落筆記依序排入 3x3 角落格（1..9 對應或緊湊排列於四周）
          const slots = new Array(9).fill('');
          const cornerOrder = [0, 2, 6, 8, 1, 3, 5, 7, 4];
          cell.corner.forEach((digit, idx) => {
            if (idx < cornerOrder.length) {
              slots[cornerOrder[idx]] = String(digit);
            }
          });
          html += `<div class="cell-corner-marks">${slots.map((s) => `<span>${s}</span>`).join('')}</div>`;
        }
        if (cell.center.length > 0) {
          html += `<div class="cell-center-marks">${cell.center.join('')}</div>`;
        }
        el.innerHTML = html;
      }
    }

    if (selected.size === 0) {
      this.selectionInfoEl.textContent = '已選取 0 格 · 支援拖曳框選、長按全選同數';
    } else if (selected.size === 1 && primaryCell !== null) {
      const r = Math.floor(primaryCell / 9) + 1;
      const c = (primaryCell % 9) + 1;
      this.selectionInfoEl.textContent = `已選取 R${r}C${c} · 長按可全選相同數字/筆記`;
    } else {
      this.selectionInfoEl.textContent = `已多選 ${selected.size} 格`;
    }
  }
}
