/**
 * 3D 立體 Staunton 西洋棋 SVG 棋子產生器 (chessPieces.js)
 * ------------------------------------------------------------
 * - 全程使用 document.createElementNS 建立 SVG，零 innerHTML、零外部資源。
 * - 透過線性漸層、高光反光線與底部陰影呈現立體質感。
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
let uidCounter = 0;

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    const keys = Object.keys(attrs);
    for (let i = 0; i < keys.length; i += 1) {
      el.setAttribute(keys[i], String(attrs[keys[i]]));
    }
  }
  return el;
}

function addLinearGradient(defs, id, x1, y1, x2, y2, stops) {
  const grad = svgEl('linearGradient', { id, x1, y1, x2, y2 });
  for (let i = 0; i < stops.length; i += 1) {
    grad.appendChild(svgEl('stop', { offset: stops[i][0], 'stop-color': stops[i][1] }));
  }
  defs.appendChild(grad);
}

function addRadialGradient(defs, id, cx, cy, r, stops) {
  const grad = svgEl('radialGradient', { id, cx, cy, r });
  for (let i = 0; i < stops.length; i += 1) {
    grad.appendChild(svgEl('stop', {
      offset: stops[i][0],
      'stop-color': stops[i][1],
      'stop-opacity': stops[i][2] !== undefined ? stops[i][2] : 1
    }));
  }
  defs.appendChild(grad);
}

/**
 * 建立單顆立體西洋棋 SVG 節點
 * @param {string} piece 棋子代碼（K/Q/R/B/N/P 或小寫）
 * @returns {SVGSVGElement}
 */
export function createChessPieceSvg(piece) {
  const isWhite = piece === piece.toUpperCase();
  const type = piece.toLowerCase();
  uidCounter += 1;
  const bodyId = 'cp-body-' + uidCounter;
  const baseId = 'cp-base-' + uidCounter;
  const shadeId = 'cp-shade-' + uidCounter;

  const svg = svgEl('svg', {
    viewBox: '0 0 64 64',
    class: 'chess-piece-svg ' + (isWhite ? 'chess-piece-white-3d' : 'chess-piece-black-3d'),
    'aria-hidden': 'true'
  });

  const defs = svgEl('defs');
  if (isWhite) {
    addLinearGradient(defs, bodyId, '0%', '0%', '100%', '100%', [
      ['0%', '#ffffff'],
      ['38%', '#f5ecda'],
      ['78%', '#d8c7a8'],
      ['100%', '#b59d78']
    ]);
    addLinearGradient(defs, baseId, '0%', '0%', '100%', '0%', [
      ['0%', '#c7b18e'],
      ['32%', '#fffdf8'],
      ['68%', '#dfd0b4'],
      ['100%', '#9c8460']
    ]);
  } else {
    addLinearGradient(defs, bodyId, '0%', '0%', '100%', '100%', [
      ['0%', '#727e96'],
      ['30%', '#3b4457'],
      ['72%', '#1e2433'],
      ['100%', '#0c1018']
    ]);
    addLinearGradient(defs, baseId, '0%', '0%', '100%', '0%', [
      ['0%', '#151a24'],
      ['34%', '#5a657a'],
      ['68%', '#242b3a'],
      ['100%', '#0b0e15']
    ]);
  }
  addRadialGradient(defs, shadeId, '50%', '50%', '50%', [
    ['0%', '#000000', 0.42],
    ['70%', '#000000', 0.16],
    ['100%', '#000000', 0]
  ]);
  svg.appendChild(defs);

  const stroke = isWhite ? '#5a4631' : '#090c12';
  const rim = isWhite ? 'rgba(255,255,255,0.85)' : 'rgba(210,225,255,0.34)';
  const accentStroke = isWhite ? '#8b7152' : 'rgba(180,200,235,0.4)';

  // 地面立體陰影
  svg.appendChild(svgEl('ellipse', {
    cx: 32,
    cy: 56.5,
    rx: 21,
    ry: 5.5,
    fill: 'url(#' + shadeId + ')'
  }));

  const g = svgEl('g', {
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round'
  });

  if (type === 'p') {
    // 兵 (Pawn)
    g.appendChild(svgEl('path', {
      d: 'M18 53 C18 47 24 44 26 39 C26 34 23 31 23 28 L41 28 C41 31 38 34 38 39 C40 44 46 47 46 53 Z',
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    g.appendChild(svgEl('circle', {
      cx: 32,
      cy: 20,
      r: 9.2,
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    g.appendChild(svgEl('rect', {
      x: 21,
      y: 27.5,
      width: 22,
      height: 4.5,
      rx: 2.2,
      fill: 'url(#' + baseId + ')',
      stroke,
      'stroke-width': 1.8
    }));
    // 反光
    g.appendChild(svgEl('path', {
      d: 'M27.5 16 C28.5 14 31 13.5 32.5 14',
      fill: 'none',
      stroke: rim,
      'stroke-width': 2.1
    }));
    g.appendChild(svgEl('path', {
      d: 'M28.5 34 C27.5 39 24.5 43.5 22 48.5',
      fill: 'none',
      stroke: rim,
      'stroke-width': 1.6
    }));
  } else if (type === 'r') {
    // 車 (Rook)
    g.appendChild(svgEl('path', {
      d: 'M17 53 L19 46 L22 43 L23 24 L17 19 L17 11 L23 11 L23 16 L28 16 L28 11 L36 11 L36 16 L41 16 L41 11 L47 11 L47 19 L41 24 L42 43 L45 46 L47 53 Z',
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    g.appendChild(svgEl('rect', {
      x: 19,
      y: 20.5,
      width: 26,
      height: 4,
      rx: 1.5,
      fill: 'url(#' + baseId + ')',
      stroke,
      'stroke-width': 1.6
    }));
    g.appendChild(svgEl('rect', {
      x: 20,
      y: 42.5,
      width: 24,
      height: 4,
      rx: 1.5,
      fill: 'url(#' + baseId + ')',
      stroke,
      'stroke-width': 1.6
    }));
    g.appendChild(svgEl('path', {
      d: 'M26 26.5 L25.5 41',
      fill: 'none',
      stroke: rim,
      'stroke-width': 2
    }));
  } else if (type === 'n') {
    // 騎士 (Knight)
    g.appendChild(svgEl('path', {
      d: 'M17 53 C17 47 21 44 23 41 C20 35 20 27 25 22 L20 24 C16.5 25 14 23 14.5 19.5 C15 16 19 14 23 13 L25 8 L31 12 C38 11.5 45 16 46.5 24 C48 31 44 38 42.5 42 C45.5 45 47 48.5 47 53 Z',
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    // 鬃毛紋理線
    g.appendChild(svgEl('path', {
      d: 'M32 14 C37 16 41 21 41.5 28 C41.8 33 39 37 37 40',
      fill: 'none',
      stroke: accentStroke,
      'stroke-width': 2
    }));
    // 眼睛與鼻孔
    g.appendChild(svgEl('circle', {
      cx: 25.5,
      cy: 17.5,
      r: 1.6,
      fill: isWhite ? '#3e2f20' : '#dbeafe'
    }));
    g.appendChild(svgEl('circle', {
      cx: 17.8,
      cy: 20.5,
      r: 1.1,
      fill: isWhite ? '#3e2f20' : '#dbeafe'
    }));
    // 高光
    g.appendChild(svgEl('path', {
      d: 'M24 27 C23.5 32 25 36 27 40',
      fill: 'none',
      stroke: rim,
      'stroke-width': 1.8
    }));
  } else if (type === 'b') {
    // 主教 (Bishop)
    g.appendChild(svgEl('circle', {
      cx: 32,
      cy: 9.5,
      r: 3.3,
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 1.8
    }));
    g.appendChild(svgEl('path', {
      d: 'M17 53 C17 47.5 22 44.5 24.5 41 L25 35 C20 31 19 23.5 24 18 C27 14.5 30 13 32 12.5 C34 13 37 14.5 40 18 C45 23.5 44 31 39 35 L39.5 41 C42 44.5 47 47.5 47 53 Z',
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    // 主教冠斜切刻痕
    g.appendChild(svgEl('path', {
      d: 'M30 22 L38 17',
      fill: 'none',
      stroke: accentStroke,
      'stroke-width': 2.2
    }));
    g.appendChild(svgEl('rect', {
      x: 22,
      y: 35,
      width: 20,
      height: 4.2,
      rx: 2,
      fill: 'url(#' + baseId + ')',
      stroke,
      'stroke-width': 1.7
    }));
    g.appendChild(svgEl('path', {
      d: 'M26.5 18 C23.5 22 23 27 25.5 31',
      fill: 'none',
      stroke: rim,
      'stroke-width': 1.9
    }));
  } else if (type === 'q') {
    // 皇后 (Queen)
    g.appendChild(svgEl('path', {
      d: 'M16 53 C16.5 47 21 44 22.5 40 L14 21 L23 29 L25 14 L32 27 L39 14 L41 29 L50 21 L41.5 40 C43 44 47.5 47 48 53 Z',
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    const pearls = [[13.5, 19.5], [24.8, 12.2], [32, 11], [39.2, 12.2], [50.5, 19.5]];
    for (let i = 0; i < pearls.length; i += 1) {
      g.appendChild(svgEl('circle', {
        cx: pearls[i][0],
        cy: pearls[i][1],
        r: 2.7,
        fill: 'url(#' + bodyId + ')',
        stroke,
        'stroke-width': 1.6
      }));
    }
    g.appendChild(svgEl('rect', {
      x: 20,
      y: 39.5,
      width: 24,
      height: 4.4,
      rx: 2,
      fill: 'url(#' + baseId + ')',
      stroke,
      'stroke-width': 1.7
    }));
    g.appendChild(svgEl('path', {
      d: 'M25.5 32 L26.5 38',
      fill: 'none',
      stroke: rim,
      'stroke-width': 1.9
    }));
  } else if (type === 'k') {
    // 國王 (King)
    g.appendChild(svgEl('path', {
      d: 'M32 6.5 L32 16 M27 11 L37 11',
      fill: 'none',
      stroke,
      'stroke-width': 4.4
    }));
    g.appendChild(svgEl('path', {
      d: 'M32 6.5 L32 16 M27 11 L37 11',
      fill: 'none',
      stroke: isWhite ? '#fff8eb' : '#94a3b8',
      'stroke-width': 2.1
    }));
    g.appendChild(svgEl('path', {
      d: 'M16 53 C16.5 47 21 44 22.5 40 L17 26 C15.5 21 20 17 25 18 C28.5 18.7 30.5 21 32 23 C33.5 21 35.5 18.7 39 18 C44 17 48.5 21 47 26 L41.5 40 C43 44 47.5 47 48 53 Z',
      fill: 'url(#' + bodyId + ')',
      stroke,
      'stroke-width': 2.2
    }));
    g.appendChild(svgEl('rect', {
      x: 19.5,
      y: 39.5,
      width: 25,
      height: 4.4,
      rx: 2,
      fill: 'url(#' + baseId + ')',
      stroke,
      'stroke-width': 1.7
    }));
    g.appendChild(svgEl('path', {
      d: 'M21.5 23 C20 26 22 32 24.5 37',
      fill: 'none',
      stroke: rim,
      'stroke-width': 1.9
    }));
    g.appendChild(svgEl('path', {
      d: 'M32 23 L32 39',
      fill: 'none',
      stroke: accentStroke,
      'stroke-width': 1.7
    }));
  }

  // 共用加厚立體底座
  g.appendChild(svgEl('rect', {
    x: 13.5,
    y: 49.5,
    width: 37,
    height: 6.2,
    rx: 3.1,
    fill: 'url(#' + baseId + ')',
    stroke,
    'stroke-width': 2.2
  }));
  // 底座高光線
  g.appendChild(svgEl('path', {
    d: 'M17.5 51.5 L34 51.5',
    fill: 'none',
    stroke: rim,
    'stroke-width': 1.5
  }));

  svg.appendChild(g);
  return svg;
}
