const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

/**
 * 繪製互動式勝率曲線圖（點擊可跳轉至該步）
 */
export function renderWinRateChart(container, records, currentIndex, onJumpTo) {
  const width = 460;
  const height = 130;
  const padL = 32;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'winrate-svg',
    role: 'img',
    'aria-label': '紅方勝率曲線圖',
  });

  // 50% 中線與背景
  svg.appendChild(svgEl('rect', {
    x: padL, y: padT, width: plotW, height: plotH / 2,
    fill: 'rgba(220, 38, 38, 0.08)',
  }));
  svg.appendChild(svgEl('rect', {
    x: padL, y: padT + plotH / 2, width: plotW, height: plotH / 2,
    fill: 'rgba(31, 41, 55, 0.08)',
  }));
  svg.appendChild(svgEl('line', {
    x1: padL, y1: padT + plotH / 2, x2: padL + plotW, y2: padT + plotH / 2,
    stroke: '#9ca3af', 'stroke-width': 1, 'stroke-dasharray': '4 3',
  }));

  svg.appendChild(svgEl('text', { x: 4, y: padT + 10, 'font-size': 10, fill: '#9ca3af' }, '100%'));
  svg.appendChild(svgEl('text', { x: 10, y: padT + plotH / 2 + 3, 'font-size': 10, fill: '#9ca3af' }, '50%'));
  svg.appendChild(svgEl('text', { x: 16, y: padT + plotH, 'font-size': 10, fill: '#9ca3af' }, '0%'));

  if (!records || records.length === 0) {
    svg.appendChild(svgEl('text', {
      x: width / 2, y: height / 2, 'text-anchor': 'middle',
      'font-size': 12, fill: '#6b7280',
    }, '尚無對局步數'));
    container.replaceChildren(svg);
    return;
  }

  const total = Math.max(1, records.length - 1);
  const points = records.map((rec, idx) => {
    const x = padL + (idx / total) * plotW;
    const rate = Math.max(0, Math.min(100, rec.redWinRate ?? 50));
    const y = padT + ((100 - rate) / 100) * plotH;
    return { x, y, idx, rate };
  });

  const polylinePts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('polyline', {
    points: polylinePts,
    fill: 'none',
    stroke: '#c81e1e',
    'stroke-width': 2.2,
    'stroke-linejoin': 'round',
  }));

  // 當前手數垂直指示線
  const activePt = points[Math.min(currentIndex, points.length - 1)];
  if (activePt) {
    svg.appendChild(svgEl('line', {
      x1: activePt.x, y1: padT, x2: activePt.x, y2: padT + plotH,
      stroke: '#2563eb', 'stroke-width': 1.5,
    }));
  }

  // 可點擊節點
  for (const pt of points) {
    const isActive = pt.idx === currentIndex;
    const dot = svgEl('circle', {
      cx: pt.x, cy: pt.y,
      r: isActive ? 5 : 3.5,
      fill: isActive ? '#2563eb' : '#c81e1e',
      stroke: '#ffffff',
      'stroke-width': isActive ? 2 : 1,
      style: 'cursor: pointer;',
    });
    dot.addEventListener('click', () => onJumpTo(pt.idx));
    svg.appendChild(dot);
  }

  container.replaceChildren(svg);
}

/**
 * 產生純文字棋譜字串供一鍵複製
 */
export function buildNotationText(mode, records) {
  const title = mode === 'dark' ? '【台灣暗棋 4×8 棋譜】' : '【傳統象棋 9×10 棋譜】';
  const lines = [title];
  for (let i = 1; i < records.length; i++) {
    const rec = records[i];
    const tag = rec.quality?.tag ? ` [${rec.quality.tag}]` : '';
    lines.push(`${i}. ${rec.notation || '落子'}${tag}（紅勝率 ${rec.redWinRate}%）`);
  }
  return lines.join('\n');
}
