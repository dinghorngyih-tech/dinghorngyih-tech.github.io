import { RED, getPieceLabel } from '../core/types.js';
import { DARK_ROWS, DARK_COLS } from '../core/darkChessEngine.js';
import { XQ_ROWS, XQ_COLS } from '../core/xiangqiEngine.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

/**
 * 繪製 4x8 台灣暗棋 SVG 棋盤
 */
export function renderDarkChessSvg(container, state, ui, onCellTap) {
  const cellSize = 72;
  const pad = 16;
  const width = DARK_COLS * cellSize + pad * 2;
  const height = DARK_ROWS * cellSize + pad * 2;

  const svg = el('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'board-svg dark-board-svg',
    role: 'grid',
    'aria-label': '台灣暗棋 4x8 棋盤',
  });

  // 木紋底板
  svg.appendChild(el('rect', {
    x: 0, y: 0, width, height, rx: 14,
    fill: '#dfb16b', stroke: '#8c5a2b', 'stroke-width': 4,
  }));

  // 格線
  for (let r = 0; r <= DARK_ROWS; r++) {
    const y = pad + r * cellSize;
    svg.appendChild(el('line', {
      x1: pad, y1: y, x2: pad + DARK_COLS * cellSize, y2: y,
      stroke: '#5b3a1a', 'stroke-width': r === 0 || r === DARK_ROWS ? 2.5 : 1.5,
    }));
  }
  for (let c = 0; c <= DARK_COLS; c++) {
    const x = pad + c * cellSize;
    svg.appendChild(el('line', {
      x1: x, y1: pad, x2: x, y2: pad + DARK_ROWS * cellSize,
      stroke: '#5b3a1a', 'stroke-width': c === 0 || c === DARK_COLS ? 2.5 : 1.5,
    }));
  }

  const legalMap = new Map();
  for (const t of ui.legalTargets || []) {
    legalMap.set(`${t.r},${t.c}`, t);
  }

  for (let r = 0; r < DARK_ROWS; r++) {
    for (let c = 0; c < DARK_COLS; c++) {
      const cx = pad + c * cellSize + cellSize / 2;
      const cy = pad + r * cellSize + cellSize / 2;
      const cellGroup = el('g', { class: 'board-cell', style: 'cursor: pointer;' });

      // 透明點擊熱區
      cellGroup.appendChild(el('rect', {
        x: pad + c * cellSize + 1,
        y: pad + r * cellSize + 1,
        width: cellSize - 2,
        height: cellSize - 2,
        fill: 'transparent',
      }));

      // 上一手標記
      if (ui.lastMove && ((ui.lastMove.from?.r === r && ui.lastMove.from?.c === c) || (ui.lastMove.to?.r === r && ui.lastMove.to?.c === c) || (ui.lastMove.r === r && ui.lastMove.c === c))) {
        cellGroup.appendChild(el('rect', {
          x: pad + c * cellSize + 3,
          y: pad + r * cellSize + 3,
          width: cellSize - 6,
          height: cellSize - 6,
          rx: 8,
          fill: 'rgba(234, 179, 8, 0.28)',
          stroke: '#d97706',
          'stroke-width': 1.5,
        }));
      }

      const piece = state.board[r][c];
      const isSelected = ui.selected && ui.selected.r === r && ui.selected.c === c;
      const legalTarget = legalMap.get(`${r},${c}`);

      if (piece) {
        if (!piece.revealed) {
          // 蓋牌（暗棋）
          cellGroup.appendChild(el('circle', {
            cx, cy: cy + 2, r: 26, fill: 'rgba(0,0,0,0.22)',
          }));
          cellGroup.appendChild(el('circle', {
            cx, cy, r: 26,
            fill: legalTarget ? '#9a3412' : '#7c4a21',
            stroke: legalTarget ? '#ef4444' : '#3e230d',
            'stroke-width': legalTarget ? 3 : 2,
          }));
          cellGroup.appendChild(el('circle', {
            cx, cy, r: 20, fill: 'none',
            stroke: 'rgba(255,235,200,0.35)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3',
          }));
        } else {
          // 明棋
          const isRed = piece.color === RED;
          cellGroup.appendChild(el('circle', {
            cx, cy: cy + 2, r: 26, fill: 'rgba(0,0,0,0.22)',
          }));
          cellGroup.appendChild(el('circle', {
            cx, cy, r: 26,
            fill: '#fdf4e3',
            stroke: isSelected ? '#2563eb' : (legalTarget ? '#dc2626' : '#a87d4f'),
            'stroke-width': isSelected || legalTarget ? 3.5 : 2,
          }));
          cellGroup.appendChild(el('circle', {
            cx, cy, r: 21,
            fill: 'none',
            stroke: isRed ? '#c81e1e' : '#1f2937',
            'stroke-width': 1.2,
          }));
          const label = el('text', {
            x: cx, y: cy + 8,
            'text-anchor': 'middle',
            'font-size': 25,
            'font-weight': 800,
            fill: isRed ? '#c81e1e' : '#111827',
            'font-family': '"Noto Serif TC", "DFKai-SB", "BiauKai", serif',
            'pointer-events': 'none',
          }, getPieceLabel(piece));
          cellGroup.appendChild(label);
        }
      }

      // 合法移動點（空格）或可吃子外框
      if (legalTarget && legalTarget.kind === 'move') {
        cellGroup.appendChild(el('circle', {
          cx, cy, r: 9,
          fill: 'rgba(37, 99, 235, 0.78)',
          stroke: '#ffffff',
          'stroke-width': 2,
        }));
      } else if (legalTarget && legalTarget.kind === 'capture') {
        cellGroup.appendChild(el('circle', {
          cx, cy, r: 29,
          fill: 'none',
          stroke: '#ef4444',
          'stroke-width': 3,
          'stroke-dasharray': '5 3',
        }));
      }

      cellGroup.addEventListener('click', () => onCellTap(r, c));
      svg.appendChild(cellGroup);
    }
  }

  container.replaceChildren(svg);
}

/**
 * 繪製 9x10 傳統大盤象棋 SVG 棋盤
 */
export function renderXiangqiSvg(container, state, ui, onCellTap) {
  const cell = 56;
  const padX = 34;
  const padY = 34;
  const width = (XQ_COLS - 1) * cell + padX * 2;
  const height = (XQ_ROWS - 1) * cell + padY * 2;

  const svg = el('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'board-svg xq-board-svg',
    role: 'grid',
    'aria-label': '傳統大盤象棋 9x10 棋盤',
  });

  // 棋盤底色
  svg.appendChild(el('rect', {
    x: 0, y: 0, width, height, rx: 14,
    fill: '#e8c488', stroke: '#7c4a1d', 'stroke-width': 4,
  }));

  // 橫線 (10條)
  for (let r = 0; r < XQ_ROWS; r++) {
    const y = padY + r * cell;
    svg.appendChild(el('line', {
      x1: padX, y1: y, x2: padX + (XQ_COLS - 1) * cell, y2: y,
      stroke: '#4b2e12', 'stroke-width': (r === 0 || r === XQ_ROWS - 1) ? 2.2 : 1.3,
    }));
  }

  // 直線 (9條，中間楚河漢界斷開)
  for (let c = 0; c < XQ_COLS; c++) {
    const x = padX + c * cell;
    if (c === 0 || c === XQ_COLS - 1) {
      svg.appendChild(el('line', {
        x1: x, y1: padY, x2: x, y2: padY + (XQ_ROWS - 1) * cell,
        stroke: '#4b2e12', 'stroke-width': 2.2,
      }));
    } else {
      svg.appendChild(el('line', {
        x1: x, y1: padY, x2: x, y2: padY + 4 * cell,
        stroke: '#4b2e12', 'stroke-width': 1.3,
      }));
      svg.appendChild(el('line', {
        x1: x, y1: padY + 5 * cell, x2: x, y2: padY + 9 * cell,
        stroke: '#4b2e12', 'stroke-width': 1.3,
      }));
    }
  }

  // 九宮斜線
  const drawCross = (r1, c1, r2, c2) => {
    svg.appendChild(el('line', {
      x1: padX + c1 * cell, y1: padY + r1 * cell,
      x2: padX + c2 * cell, y2: padY + r2 * cell,
      stroke: '#4b2e12', 'stroke-width': 1.3,
    }));
  };
  drawCross(0, 3, 2, 5);
  drawCross(0, 5, 2, 3);
  drawCross(7, 3, 9, 5);
  drawCross(7, 5, 9, 3);

  // 楚河漢界文字
  const riverY = padY + 4.65 * cell;
  svg.appendChild(el('text', {
    x: padX + 2 * cell, y: riverY, 'text-anchor': 'middle',
    'font-size': 22, 'font-weight': 700, fill: '#5b3a1a',
    'font-family': '"Noto Serif TC", "DFKai-SB", serif',
  }, '楚 河'));
  svg.appendChild(el('text', {
    x: padX + 6 * cell, y: riverY, 'text-anchor': 'middle',
    'font-size': 22, 'font-weight': 700, fill: '#5b3a1a',
    'font-family': '"Noto Serif TC", "DFKai-SB", serif',
  }, '漢 界'));

  const legalMap = new Map();
  for (const t of ui.legalTargets || []) {
    legalMap.set(`${t.r},${t.c}`, t);
  }

  // 棋子與點擊熱區
  for (let r = 0; r < XQ_ROWS; r++) {
    for (let c = 0; c < XQ_COLS; c++) {
      const cx = padX + c * cell;
      const cy = padY + r * cell;
      const g = el('g', { style: 'cursor: pointer;' });

      g.appendChild(el('rect', {
        x: cx - cell / 2, y: cy - cell / 2,
        width: cell, height: cell,
        fill: 'transparent',
      }));

      // 上一手起迄點提示
      if (ui.lastMove && ((ui.lastMove.from?.r === r && ui.lastMove.from?.c === c) || (ui.lastMove.to?.r === r && ui.lastMove.to?.c === c))) {
        g.appendChild(el('rect', {
          x: cx - 23, y: cy - 23, width: 46, height: 46, rx: 8,
          fill: 'rgba(234, 179, 8, 0.28)',
          stroke: '#d97706', 'stroke-width': 1.5,
        }));
      }

      const piece = state.board[r][c];
      const isSelected = ui.selected && ui.selected.r === r && ui.selected.c === c;
      const legalTarget = legalMap.get(`${r},${c}`);

      if (piece) {
        const isRed = piece.color === RED;
        const isCheckedKing = state.inCheck === piece.color && piece.type === 'king';

        g.appendChild(el('circle', {
          cx, cy: cy + 2, r: 22.5, fill: 'rgba(0,0,0,0.24)',
        }));
        g.appendChild(el('circle', {
          cx, cy, r: 22.5,
          fill: isCheckedKing ? '#fee2e2' : '#fdf4e3',
          stroke: isSelected ? '#2563eb' : (legalTarget ? '#dc2626' : (isCheckedKing ? '#dc2626' : '#9c6e3b')),
          'stroke-width': (isSelected || legalTarget || isCheckedKing) ? 3.2 : 1.8,
        }));
        g.appendChild(el('circle', {
          cx, cy, r: 18,
          fill: 'none',
          stroke: isRed ? '#c81e1e' : '#1f2937',
          'stroke-width': 1.1,
        }));
        g.appendChild(el('text', {
          x: cx, y: cy + 7.5,
          'text-anchor': 'middle',
          'font-size': 21,
          'font-weight': 800,
          fill: isRed ? '#c81e1e' : '#111827',
          'font-family': '"Noto Serif TC", "DFKai-SB", "BiauKai", serif',
          'pointer-events': 'none',
        }, getPieceLabel(piece)));
      }

      if (legalTarget && legalTarget.kind === 'move') {
        g.appendChild(el('circle', {
          cx, cy, r: 7.5,
          fill: 'rgba(37, 99, 235, 0.82)',
          stroke: '#ffffff',
          'stroke-width': 2,
        }));
      } else if (legalTarget && legalTarget.kind === 'capture') {
        g.appendChild(el('circle', {
          cx, cy, r: 24.5,
          fill: 'none',
          stroke: '#ef4444',
          'stroke-width': 2.8,
          'stroke-dasharray': '5 3',
        }));
      }

      g.addEventListener('click', () => onCellTap(r, c));
      svg.appendChild(g);
    }
  }

  container.replaceChildren(svg);
}
