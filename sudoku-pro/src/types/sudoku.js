/**
 * @typedef {'classic' | 'killer' | 'arrow'} GameMode
 * @typedef {'easy' | 'medium' | 'hard' | 'master'} Difficulty
 * @typedef {'normal' | 'corner' | 'center' | 'color'} InputMode
 *
 * @typedef {Object} KillerCage
 * @property {string} id
 * @property {number[]} cells - 格索引陣列 (0..80)，已排序
 * @property {number} sum - 籠子總和
 *
 * @typedef {Object} ArrowPath
 * @property {string} id
 * @property {number} bulb - 圓圈格索引 (0..80)
 * @property {number[]} shaft - 箭身與箭頭路徑格索引 (不包含 bulb)
 *
 * @typedef {Object} PuzzleData
 * @property {GameMode} mode
 * @property {Difficulty} difficulty
 * @property {number[]} givens - 長度 81，0 表示空白
 * @property {number[]} solution - 長度 81，完整解答
 * @property {KillerCage[]} cages - 殺手數獨籠子
 * @property {ArrowPath[]} arrows - 箭頭數獨路徑
 *
 * @typedef {Object} CellState
 * @property {number} value - 0 表示未填
 * @property {boolean} given - 是否為題目預給數字
 * @property {number[]} corner - 角落筆記 (1..9)
 * @property {number[]} center - 中央筆記 (1..9)
 * @property {string | null} color - 塗色 ID
 *
 * @typedef {Object} ShortcutMap
 * @property {string} modeNormal
 * @property {string} modeCorner
 * @property {string} modeCenter
 * @property {string} modeColor
 * @property {string} color1
 * @property {string} color2
 * @property {string} color3
 * @property {string} color4
 * @property {string} color5
 * @property {string} color6
 * @property {string} colorClear
 */

export const VARIANT_LABELS = {
  classic: '經典數獨',
  killer: '殺手數獨 · 零提示',
  arrow: '箭頭數獨',
};

export const INPUT_MODE_HINTS = {
  normal: 'Normal：填入確定數字（大字體居中）',
  corner: 'Corner：角落筆記（避開殺手總和位置）',
  center: 'Center：中央筆記（小字體居中候選數）',
  color: 'Color：推理塗色（標記強弱鏈）',
};

/**
 * 高對比度推理塗色盤（適合強弱鏈標記與白底黑字對比）
 */
export const COLOR_PALETTE = [
  { id: 'c1', name: '天藍', bg: 'rgba(56, 189, 248, 0.36)', swatch: '#38bdf8' },
  { id: 'c2', name: '珊瑚紅', bg: 'rgba(248, 113, 113, 0.36)', swatch: '#f87171' },
  { id: 'c3', name: '琥珀黃', bg: 'rgba(250, 204, 21, 0.38)', swatch: '#facc15' },
  { id: 'c4', name: '翡翠綠', bg: 'rgba(52, 211, 153, 0.36)', swatch: '#34d399' },
  { id: 'c5', name: '紫羅蘭', bg: 'rgba(167, 139, 250, 0.38)', swatch: '#a78bfa' },
  { id: 'c6', name: '蜜桃橘', bg: 'rgba(251, 146, 60, 0.38)', swatch: '#fb923c' },
];

export const DEFAULT_SHORTCUTS = {
  modeNormal: 'z',
  modeCorner: 'x',
  modeCenter: 'c',
  modeColor: 'v',
  color1: '1',
  color2: '2',
  color3: '3',
  color4: '4',
  color5: '5',
  color6: '6',
  colorClear: '0',
};

export const SHORTCUT_LABELS = {
  modeNormal: '切換「確定數字」模式',
  modeCorner: '切換「角落筆記」模式',
  modeCenter: '切換「中央筆記」模式',
  modeColor: '切換「推理塗色」模式',
  color1: '塗色 1（天藍）',
  color2: '塗色 2（珊瑚紅）',
  color3: '塗色 3（琥珀黃）',
  color4: '塗色 4（翡翠綠）',
  color5: '塗色 5（紫羅蘭）',
  color6: '塗色 6（蜜桃橘）',
  colorClear: '清除選取格顏色',
};
