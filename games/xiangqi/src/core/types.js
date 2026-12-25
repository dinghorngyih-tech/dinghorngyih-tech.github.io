export const RED = 'red';
export const BLACK = 'black';

export const GAME_MODES = {
  DARK_CHESS: 'dark',
  XIANGQI: 'xiangqi',
  PUZZLE: 'puzzle',
};

export const PLAY_TYPES = {
  PVE: 'pve',
  PVP: 'pvp', // 同機雙人模擬對戰（含計時、悔棋請求）
};

export const AI_LEVELS = {
  NOVICE: 'novice',
  ADVANCED: 'advanced',
  MASTER: 'master',
};

// 棋種代碼
export const PIECE_TYPES = {
  KING: 'king',       // 帥 / 將
  ADVISOR: 'advisor', // 仕 / 士
  ELEPHANT: 'elephant', // 相 / 象
  CHARIOT: 'chariot', // 俥 / 車
  HORSE: 'horse',     // 傌 / 馬
  CANNON: 'cannon',   // 炮 / 包
  SOLDIER: 'soldier', // 兵 / 卒
};

export const PIECE_LABELS = {
  red: {
    king: '帥',
    advisor: '仕',
    elephant: '相',
    chariot: '俥',
    horse: '傌',
    cannon: '炮',
    soldier: '兵',
  },
  black: {
    king: '將',
    advisor: '士',
    elephant: '象',
    chariot: '車',
    horse: '馬',
    cannon: '包',
    soldier: '卒',
  },
};

export const DARK_RANK = {
  king: 7,
  advisor: 6,
  elephant: 5,
  chariot: 4,
  horse: 3,
  cannon: 2,
  soldier: 1,
};

export const PIECE_BASE_VALUE = {
  king: 10000,
  chariot: 900,
  cannon: 450,
  horse: 400,
  elephant: 200,
  advisor: 200,
  soldier: 100,
};

export function oppositeColor(color) {
  return color === RED ? BLACK : RED;
}

export function getPieceLabel(piece) {
  if (!piece) return '';
  return PIECE_LABELS[piece.color]?.[piece.type] || '';
}
