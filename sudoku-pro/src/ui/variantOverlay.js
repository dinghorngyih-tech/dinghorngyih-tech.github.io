import { gameStore } from '../store/gameStore.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export class VariantOverlay {
  /**
   * @param {SVGSVGElement} svgEl
   */
  constructor(svgEl) {
    this.svgEl = svgEl;
  }

  render() {
    const puzzle = gameStore.puzzle;
    this.svgEl.innerHTML = '';
    if (!puzzle) return;

    if (puzzle.mode === 'killer') {
      this.renderKillerCages(puzzle.cages);
    } else if (puzzle.mode === 'arrow') {
      this.renderArrows(puzzle.arrows);
    }
  }

  /**
   * 繪製殺手數獨內縮虛線籠子邊框與左上角總和
   * @param {import('../types/sudoku.js').KillerCage[]} cages
   */
  renderKillerCages(cages) {
    const inset = 7;
    const size = 100;

    for (const cage of cages) {
      const cellSet = new Set(cage.cells);
      const segments = [];

      for (const idx of cage.cells) {
        const r = Math.floor(idx / 9);
        const c = idx % 9;
        const x0 = c * size;
        const y0 = r * size;
        const x1 = x0 + size;
        const y1 = y0 + size;

        const hasTop = r > 0 && cellSet.has((r - 1) * 9 + c);
        const hasBottom = r < 8 && cellSet.has((r + 1) * 9 + c);
        const hasLeft = c > 0 && cellSet.has(r * 9 + (c - 1));
        const hasRight = c < 8 && cellSet.has(r * 9 + (c + 1));

        // 頂邊
        if (!hasTop) {
          const sx = hasLeft ? x0 : x0 + inset;
          const ex = hasRight ? x1 : x1 - inset;
          segments.push(`M ${sx} ${y0 + inset} L ${ex} ${y0 + inset}`);
        } else {
          if (hasLeft && !cellSet.has((r - 1) * 9 + (c - 1))) {
            segments.push(`M ${x0} ${y0 + inset} L ${x0 + inset} ${y0 + inset} L ${x0 + inset} ${y0}`);
          }
          if (hasRight && !cellSet.has((r - 1) * 9 + (c + 1))) {
            segments.push(`M ${x1} ${y0 + inset} L ${x1 - inset} ${y0 + inset} L ${x1 - inset} ${y0}`);
          }
        }

        // 底邊
        if (!hasBottom) {
          const sx = hasLeft ? x0 : x0 + inset;
          const ex = hasRight ? x1 : x1 - inset;
          segments.push(`M ${sx} ${y1 - inset} L ${ex} ${y1 - inset}`);
        } else {
          if (hasLeft && !cellSet.has((r + 1) * 9 + (c - 1))) {
            segments.push(`M ${x0} ${y1 - inset} L ${x0 + inset} ${y1 - inset} L ${x0 + inset} ${y1}`);
          }
          if (hasRight && !cellSet.has((r + 1) * 9 + (c + 1))) {
            segments.push(`M ${x1} ${y1 - inset} L ${x1 - inset} ${y1 - inset} L ${x1 - inset} ${y1}`);
          }
        }

        // 左邊
        if (!hasLeft) {
          const sy = hasTop ? y0 : y0 + inset;
          const ey = hasBottom ? y1 : y1 - inset;
          segments.push(`M ${x0 + inset} ${sy} L ${x0 + inset} ${ey}`);
        }

        // 右邊
        if (!hasRight) {
          const sy = hasTop ? y0 : y0 + inset;
          const ey = hasBottom ? y1 : y1 - inset;
          segments.push(`M ${x1 - inset} ${sy} L ${x1 - inset} ${ey}`);
        }
      }

      const path = createSvgEl('path', {
        d: segments.join(' '),
        fill: 'none',
        stroke: '#334155',
        'stroke-width': '2',
        'stroke-dasharray': '5 4',
        'stroke-linecap': 'round',
      });
      this.svgEl.appendChild(path);

      // 左上角總和數字（附白色小遮罩避免虛線穿過文字）
      const topLeftIdx = cage.cells[0];
      const tr = Math.floor(topLeftIdx / 9);
      const tc = topLeftIdx % 9;
      const tx = tc * size + 10;
      const ty = tr * size + 9;

      const sumText = String(cage.sum);
      const bgWidth = sumText.length > 1 ? 26 : 18;

      this.svgEl.appendChild(
        createSvgEl('rect', {
          x: tx - 2,
          y: ty - 3,
          width: bgWidth,
          height: 18,
          rx: 3,
          fill: 'rgba(255,255,255,0.92)',
        })
      );

      const textEl = createSvgEl('text', {
        x: tx,
        y: ty + 11,
        fill: '#0f172a',
        'font-size': '16',
        'font-weight': '700',
        'font-family': 'JetBrains Mono, monospace',
      });
      textEl.textContent = sumText;
      this.svgEl.appendChild(textEl);
    }
  }

  /**
   * 繪製箭頭數獨 SVG 層：圓圈、轉折箭身與箭頭，支援點擊整條箭頭全選
   * @param {import('../types/sudoku.js').ArrowPath[]} arrows
   */
  renderArrows(arrows) {
    const cellCenter = (idx) => ({
      x: (idx % 9) * 100 + 50,
      y: Math.floor(idx / 9) * 100 + 50,
    });

    for (const arrow of arrows) {
      const isSelectedArrow = gameStore.selectedArrowId === arrow.id;
      const strokeColor = isSelectedArrow ? '#0284c7' : '#64748b';
      const fillColor = isSelectedArrow ? 'rgba(56, 189, 248, 0.20)' : 'rgba(241, 245, 249, 0.72)';

      const group = createSvgEl('g', { 'data-arrow-id': arrow.id });
      const bulbPt = cellCenter(arrow.bulb);
      const shaftPts = arrow.shaft.map(cellCenter);

      // 計算從圓圈邊緣出發的第一點
      const firstShaft = shaftPts[0];
      const dx0 = firstShaft.x - bulbPt.x;
      const dy0 = firstShaft.y - bulbPt.y;
      const len0 = Math.hypot(dx0, dy0) || 1;
      const radius = 36;
      const startPt = {
        x: bulbPt.x + (dx0 / len0) * radius,
        y: bulbPt.y + (dy0 / len0) * radius,
      };

      const linePoints = [startPt, ...shaftPts];
      const pathD = linePoints
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');

      // 箭頭尖端翼線
      const last = linePoints[linePoints.length - 1];
      const prev = linePoints[linePoints.length - 2];
      const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
      const headLen = 18;
      const wing1 = {
        x: last.x - headLen * Math.cos(angle - Math.PI / 6),
        y: last.y - headLen * Math.sin(angle - Math.PI / 6),
      };
      const wing2 = {
        x: last.x - headLen * Math.cos(angle + Math.PI / 6),
        y: last.y - headLen * Math.sin(angle + Math.PI / 6),
      };

      // 圓圈
      group.appendChild(
        createSvgEl('circle', {
          cx: bulbPt.x,
          cy: bulbPt.y,
          r: radius,
          fill: fillColor,
          stroke: strokeColor,
          'stroke-width': isSelectedArrow ? '4.5' : '3.5',
        })
      );

      // 可見箭身
      group.appendChild(
        createSvgEl('path', {
          d: pathD,
          fill: 'none',
          stroke: strokeColor,
          'stroke-width': isSelectedArrow ? '4.5' : '3.5',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          opacity: '0.85',
        })
      );

      // 可見箭頭尖端
      group.appendChild(
        createSvgEl('path', {
          d: `M ${wing1.x.toFixed(1)} ${wing1.y.toFixed(1)} L ${last.x.toFixed(1)} ${last.y.toFixed(1)} L ${wing2.x.toFixed(1)} ${wing2.y.toFixed(1)}`,
          fill: 'none',
          stroke: strokeColor,
          'stroke-width': isSelectedArrow ? '4.5' : '3.5',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        })
      );

      // 透明寬點擊熱區，方便點擊路徑全選整條箭頭
      const hitPath = createSvgEl('path', {
        d: pathD,
        fill: 'none',
        stroke: 'transparent',
        'stroke-width': '22',
        class: 'arrow-hit-area',
      });
      hitPath.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        gameStore.setSelection([arrow.bulb, ...arrow.shaft], arrow.bulb, arrow.id);
      });
      group.appendChild(hitPath);

      this.svgEl.appendChild(group);
    }
  }
}
