import { SHORTCUT_LABELS } from '../types/sudoku.js';
import { gameStore } from '../store/gameStore.js';
import { parsePuzzleCode } from '../utils/shareLink.js';

const modalRoot = () => document.getElementById('modal-root');

export function closeModal() {
  const root = modalRoot();
  if (root) root.innerHTML = '';
}

/**
 * 自訂快捷鍵設定面板
 */
export function openShortcutsModal() {
  const root = modalRoot();
  if (!root) return;

  const draft = { ...gameStore.shortcuts };
  let listeningKey = null;

  function render() {
    root.innerHTML = `
      <div class="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" id="modal-backdrop">
        <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 class="text-base font-bold text-white">自訂快捷鍵設定</h2>
              <p class="text-xs text-slate-400 mt-0.5">點擊右側按鍵框後，按下鍵盤任意單鍵即可重新綁定</p>
            </div>
            <button id="modal-close" class="text-slate-400 hover:text-white text-lg px-2">✕</button>
          </div>

          <div class="p-5 max-h-[65vh] overflow-y-auto space-y-2.5">
            ${Object.entries(SHORTCUT_LABELS)
              .map(([k, label]) => {
                const isListening = listeningKey === k;
                return `
                  <div class="flex items-center justify-between bg-surface-800/70 border border-slate-700/70 rounded-lg px-3.5 py-2">
                    <span class="text-xs text-slate-200">${label}</span>
                    <button data-bind-key="${k}" class="min-w-[72px] px-3 py-1 rounded font-mono text-xs font-bold border transition ${
                  isListening
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300 animate-pulse'
                    : 'bg-surface-950 border-slate-600 text-slate-100 hover:border-slate-400'
                }">
                      ${isListening ? '請按鍵...' : (draft[k] || '').toUpperCase()}
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="px-5 py-3.5 border-t border-slate-800 flex items-center justify-between bg-surface-950/40">
            <button id="btn-reset-shortcuts" class="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 border border-slate-700 text-xs text-slate-300 transition">
              恢復預設值
            </button>
            <div class="flex items-center gap-2">
              <button id="btn-cancel-shortcuts" class="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-slate-300 transition">
                取消
              </button>
              <button id="btn-save-shortcuts" class="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition">
                儲存設定
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#modal-close')?.addEventListener('click', cleanupAndClose);
    root.querySelector('#btn-cancel-shortcuts')?.addEventListener('click', cleanupAndClose);
    root.querySelector('#modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === root.querySelector('#modal-backdrop')) cleanupAndClose();
    });

    root.querySelectorAll('[data-bind-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        listeningKey = btn.getAttribute('data-bind-key');
        render();
      });
    });

    root.querySelector('#btn-reset-shortcuts')?.addEventListener('click', () => {
      gameStore.resetShortcuts();
      Object.assign(draft, gameStore.shortcuts);
      listeningKey = null;
      render();
    });

    root.querySelector('#btn-save-shortcuts')?.addEventListener('click', () => {
      gameStore.updateShortcuts(draft);
      cleanupAndClose();
    });
  }

  function onKeyDown(e) {
    if (!listeningKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      listeningKey = null;
      render();
      return;
    }
    const key = e.key.toLowerCase();
    if (key.length === 1) {
      draft[listeningKey] = key;
      listeningKey = null;
      render();
    }
  }

  function cleanupAndClose() {
    window.removeEventListener('keydown', onKeyDown, true);
    closeModal();
  }

  window.addEventListener('keydown', onKeyDown, true);
  render();
}

/**
 * 圖文並茂「新手遊戲規則與操作指南」彈窗
 */
export function openGuideModal() {
  const root = modalRoot();
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" id="guide-backdrop">
      <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 class="text-lg font-bold text-white">新手遊戲規則與高階操作指南</h2>
            <p class="text-xs text-slate-400 mt-0.5">專為重度解謎玩家設計的三層筆記、變體規則與快捷操作</p>
          </div>
          <button id="guide-close" class="text-slate-400 hover:text-white text-lg px-2">✕</button>
        </div>

        <div class="p-6 max-h-[75vh] overflow-y-auto space-y-6 text-sm text-slate-300">
          <!-- 三種模式圖解 -->
          <section>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-sky-400 mb-3">一、三種數獨模式規則</h3>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3.5">
                <div class="flex items-center gap-2.5 mb-2">
                  <svg width="36" height="36" viewBox="0 0 36 36" class="rounded bg-white shrink-0">
                    <rect x="2" y="2" width="32" height="32" fill="none" stroke="#0f172a" stroke-width="2"/>
                    <line x1="13" y1="2" x2="13" y2="34" stroke="#cbd5e1" stroke-width="1"/>
                    <line x1="23" y1="2" x2="23" y2="34" stroke="#cbd5e1" stroke-width="1"/>
                    <line x1="2" y1="13" x2="34" y2="13" stroke="#cbd5e1" stroke-width="1"/>
                    <line x1="2" y1="23" x2="34" y2="23" stroke="#cbd5e1" stroke-width="1"/>
                    <text x="18" y="22" text-anchor="middle" font-size="11" font-weight="bold" fill="#0f172a">9</text>
                  </svg>
                  <div class="font-bold text-white text-sm">經典數獨</div>
                </div>
                <p class="text-xs text-slate-400 leading-relaxed">每行、每列與每個 3×3 宮內皆須填入 1–9 且不重複。所有題目皆經 MRV 驗證唯一解。</p>
              </div>

              <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3.5">
                <div class="flex items-center gap-2.5 mb-2">
                  <svg width="36" height="36" viewBox="0 0 36 36" class="rounded bg-white shrink-0">
                    <rect x="4" y="4" width="28" height="16" rx="2" fill="none" stroke="#334155" stroke-width="1.5" stroke-dasharray="3 2"/>
                    <text x="7" y="13" font-size="8" font-weight="bold" fill="#0f172a">11</text>
                    <text x="23" y="30" font-size="9" font-weight="bold" fill="#1d4ed8">4</text>
                  </svg>
                  <div class="font-bold text-white text-sm">殺手數獨（全空盤）</div>
                </div>
                <p class="text-xs text-slate-400 leading-relaxed">零提示數字開局！虛線籠子內的數字不可重複，且總和必須等於左上角標示的數字。</p>
              </div>

              <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3.5">
                <div class="flex items-center gap-2.5 mb-2">
                  <svg width="36" height="36" viewBox="0 0 36 36" class="rounded bg-white shrink-0">
                    <circle cx="10" cy="18" r="6" fill="rgba(56,189,248,0.2)" stroke="#0284c7" stroke-width="1.5"/>
                    <path d="M 16 18 L 30 18 M 25 14 L 30 18 L 25 22" fill="none" stroke="#0284c7" stroke-width="1.5" stroke-linecap="round"/>
                    <text x="10" y="21" text-anchor="middle" font-size="8" font-weight="bold" fill="#0f172a">7</text>
                  </svg>
                  <div class="font-bold text-white text-sm">箭頭數獨</div>
                </div>
                <p class="text-xs text-slate-400 leading-relaxed">圓圈內的數字必須等於整條箭身（含箭頭格）所有數字的總和，且<strong>箭身數字可重複</strong>。</p>
              </div>
            </div>
          </section>

          <!-- 三層筆記系統 -->
          <section>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-sky-400 mb-3">二、三層輸入與筆記系統</h3>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div class="bg-surface-800/50 border border-slate-700/60 rounded-lg p-3">
                <div class="font-semibold text-white mb-1">1. 確定數字 (Normal · Z)</div>
                <p class="text-slate-400">大字體居中顯示。點擊「檢查盤面」前不會即時顯示紅字錯誤，完整保留純粹推理體驗。</p>
              </div>
              <div class="bg-surface-800/50 border border-slate-700/60 rounded-lg p-3">
                <div class="font-semibold text-white mb-1">2. 角落筆記 (Corner · X)</div>
                <p class="text-slate-400">小字體排列於格子四周（常用於記錄宮內雙強候選數）。殺手模式會自動下移避開左上角總和。</p>
              </div>
              <div class="bg-surface-800/50 border border-slate-700/60 rounded-lg p-3">
                <div class="font-semibold text-white mb-1">3. 中央筆記 (Center · C)</div>
                <p class="text-slate-400">居中排列候選數（常用於記錄該格所有可能數字或殺手計算器一鍵填入）。</p>
              </div>
            </div>
          </section>

          <!-- 高效率選取與塗色 -->
          <section>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-sky-400 mb-3">三、高效率選取、塗色與鍵盤流</h3>
            <ul class="space-y-1.5 text-xs text-slate-300 list-disc pl-5">
              <li><strong>拖曳框選 / Shift+Ctrl 多選</strong>：按住滑鼠左鍵拖曳可連續選取多格，或搭配 <kbd class="px-1.5 py-0.5 bg-surface-800 rounded border border-slate-600 font-mono">Shift</kbd> / <kbd class="px-1.5 py-0.5 bg-surface-800 rounded border border-slate-600 font-mono">Ctrl</kbd> 點選多格同時編輯筆記或上色。</li>
              <li><strong>雙擊全選</strong>：雙擊任一已填數字或筆記格，自動全選盤面上所有相同數字（或相同候選數）的格子。</li>
              <li><strong>箭頭 / 殺手輔助</strong>：點擊箭頭路徑可直接全選整條箭頭；點擊殺手籠子可在右側計算器劃掉排除組合並一鍵填入筆記。</li>
              <li><strong>全鍵盤導航</strong>：支援方向鍵與 <kbd class="px-1.5 py-0.5 bg-surface-800 rounded border border-slate-600 font-mono">WASD</kbd> 移動焦點，<kbd class="px-1.5 py-0.5 bg-surface-800 rounded border border-slate-600 font-mono">Ctrl+Z</kbd> / <kbd class="px-1.5 py-0.5 bg-surface-800 rounded border border-slate-600 font-mono">Ctrl+Y</kbd> 無限步數復原與重做。</li>
            </ul>
          </section>
        </div>

        <div class="px-6 py-3.5 border-t border-slate-800 flex justify-end bg-surface-950/40">
          <button id="guide-ok" class="px-5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition">
            開始解謎
          </button>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#guide-close')?.addEventListener('click', closeModal);
  root.querySelector('#guide-ok')?.addEventListener('click', closeModal);
  root.querySelector('#guide-backdrop')?.addEventListener('click', (e) => {
    if (e.target === root.querySelector('#guide-backdrop')) closeModal();
  });
}

const MODE_DISPLAY_NAMES = {
  classic: '經典數獨 (Classic)',
  killer: '殺手數獨 (Killer · 全空盤)',
  arrow: '箭頭數獨 (Arrow)',
};

const DIFF_DISPLAY_NAMES = {
  easy: '入門',
  medium: '標準',
  hard: '專家',
  master: '大師',
};

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 產生社群分享用純文字戰報
 * @param {Object} summary
 * @param {string} [challengeUrl]
 * @returns {string}
 */
export function buildBattleReport(summary, challengeUrl = 'https://dinghorngyih-tech.github.io/sudoku-pro/') {
  const modeText = summary.mode === 'classic'
    ? `經典數獨 (${DIFF_DISPLAY_NAMES[summary.difficulty] || summary.difficulty})`
    : (MODE_DISPLAY_NAMES[summary.mode] || summary.mode);

  let gradeDetail = `${summary.grade} 級（${summary.gradeTitle}）`;
  if (summary.grade === 'S') {
    gradeDetail = 'S 級（🧠 純邏輯零失誤通關）';
  } else if (summary.grade === 'A' && summary.isPureLogic) {
    gradeDetail = 'A 級（0 次檢查 · 推理高手）';
  }

  return [
    '🔢 SudokuPad Pro 推理挑戰成功！',
    `🧩 模式：${modeText}`,
    ...(summary.code ? [`📌 題號：${summary.code}`] : []),
    `🏆 評級：${gradeDetail}`,
    `⏱️ 耗時：${formatDuration(summary.elapsedSeconds)} ｜ ↩️ 復原：${summary.undoCount} 次`,
    `👉 線上挑戰：${challengeUrl}`,
  ].join('\n');
}

/**
 * 過關結算彈窗（評級徽章、PB 紀錄與戰報複製）
 * @param {Object} summary
 * @param {{ challengeUrl?: string, onNextSameMode?: () => void, onSwitchVariant?: () => void }} [handlers]
 */
export function openVictoryModal(summary, handlers = {}) {
  const root = modalRoot();
  if (!root || !summary) return;

  const modeLabel = summary.mode === 'classic'
    ? `經典數獨 · ${DIFF_DISPLAY_NAMES[summary.difficulty] || summary.difficulty}`
    : (MODE_DISPLAY_NAMES[summary.mode] || summary.mode);

  const gradeStyles = {
    S: {
      ring: 'from-amber-300 via-yellow-400 to-amber-500 text-slate-950 shadow-amber-500/40',
      text: 'text-amber-300',
    },
    A: {
      ring: 'from-sky-300 via-cyan-400 to-indigo-500 text-slate-950 shadow-sky-500/35',
      text: 'text-sky-300',
    },
    B: {
      ring: 'from-emerald-300 via-teal-400 to-emerald-500 text-slate-950 shadow-emerald-500/30',
      text: 'text-emerald-300',
    },
  }[summary.grade] || {
    ring: 'from-slate-300 to-slate-500 text-slate-950',
    text: 'text-slate-200',
  };

  const newBestHtml = summary.isNewBest
    ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tracking-wide shadow-sm animate-pulse">NEW BEST!${
        summary.fasterBySeconds > 0 ? ` 快了 ${summary.fasterBySeconds} 秒` : ' 首度通關'
      }</span>`
    : '';

  const pureLogicBadge = summary.grade === 'S'
    ? `<div class="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-400/20 to-yellow-500/20 border border-amber-400/50 text-amber-200 text-xs font-semibold shadow-sm">
         🧠 純邏輯零失誤通關
       </div>`
    : '';

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" id="victory-backdrop">
      <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <!-- 頂部評級視覺區 -->
        <div class="px-6 pt-6 pb-5 bg-gradient-to-b from-surface-800/90 to-surface-900 border-b border-slate-800 text-center relative">
          <button id="victory-close" class="absolute top-4 right-4 text-slate-400 hover:text-white text-lg px-2">✕</button>

          <div class="mx-auto w-20 h-20 rounded-2xl bg-gradient-to-br ${gradeStyles.ring} flex items-center justify-center shadow-xl font-mono text-4xl font-extrabold tracking-tight">
            ${summary.grade}
          </div>

          <h2 class="mt-3 text-lg font-bold text-white flex items-center justify-center gap-2">
            推理完成！<span class="${gradeStyles.text}">${summary.gradeTitle}</span>
          </h2>
          <p class="text-xs text-slate-400 mt-0.5">${modeLabel}</p>
          ${pureLogicBadge}
        </div>

        <!-- 數據與個人最佳紀錄 -->
        <div class="p-5 space-y-4">
          <div class="grid grid-cols-2 gap-2.5 text-xs">
            <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3">
              <div class="text-slate-400 text-[11px] flex items-center justify-between gap-1">
                <span>本局耗時</span>
                ${newBestHtml}
              </div>
              <div class="font-mono text-xl font-bold text-white mt-1">${formatDuration(summary.elapsedSeconds)}</div>
            </div>

            <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3">
              <div class="text-slate-400 text-[11px]">檢查 / 復原 / 筆記輔助</div>
              <div class="font-mono text-base font-bold text-sky-300 mt-1.5">
                ${summary.checkCount} / ${summary.undoCount} / ${summary.hintCount}
              </div>
            </div>
          </div>

          <div class="bg-surface-950/60 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs">
            <span class="text-slate-400">此模式累計通關：<strong class="text-slate-100 font-mono">${summary.clearCount}</strong> 次</span>
            <span class="text-slate-400">最佳紀錄：<strong class="text-emerald-300 font-mono">${formatDuration(summary.bestSeconds)}</strong></span>
          </div>

          <!-- 戰報複製區 -->
          <div>
            <button id="btn-copy-report" class="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20">
              <span>📋 複製解題戰報</span>
            </button>
            <div id="copy-report-feedback" class="text-center text-xs text-emerald-300 font-medium mt-1.5 min-h-[16px]"></div>
          </div>

          <!-- 快捷挑戰按鈕 -->
          <div class="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
            <button id="btn-next-same-mode" class="py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition">
              挑戰同模式下一題
            </button>
            <button id="btn-switch-variant" class="py-2 px-3 rounded-lg bg-surface-800 hover:bg-surface-700 border border-slate-700 text-slate-200 font-medium text-xs transition">
              切換挑戰變體模式
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#victory-close')?.addEventListener('click', closeModal);
  root.querySelector('#victory-backdrop')?.addEventListener('click', (e) => {
    if (e.target === root.querySelector('#victory-backdrop')) closeModal();
  });

  const copyBtn = root.querySelector('#btn-copy-report');
  const feedbackEl = root.querySelector('#copy-report-feedback');
  copyBtn?.addEventListener('click', async () => {
    const report = buildBattleReport(summary, handlers.challengeUrl);
    try {
      await navigator.clipboard.writeText(report);
      if (feedbackEl) feedbackEl.textContent = '✅ 已複製戰報，可貼上分享！';
    } catch {
      if (feedbackEl) feedbackEl.textContent = '✅ 戰報已準備好（瀏覽器未授權剪貼簿）';
    }
  });

  root.querySelector('#btn-next-same-mode')?.addEventListener('click', () => {
    closeModal();
    handlers.onNextSameMode?.();
  });

  root.querySelector('#btn-switch-variant')?.addEventListener('click', () => {
    closeModal();
    handlers.onSwitchVariant?.();
  });
}

/**
 * 題目編號查詢與輸入載入彈窗
 * @param {string} currentCode
 * @param {(parsed: { mode: string, difficulty: string, seed: number, normalized: string }) => void} onLoadCode
 */
export function openPuzzleCodeModal(currentCode, onLoadCode) {
  const root = modalRoot();
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" id="code-modal-backdrop">
      <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-white">題目編號與指定開局</h2>
            <p class="text-xs text-slate-400 mt-0.5">輸入任意題號即可重現完全相同的那一局</p>
          </div>
          <button id="code-modal-close" class="text-slate-400 hover:text-white text-lg px-2">✕</button>
        </div>

        <div class="p-5 space-y-4">
          <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3 flex items-center justify-between">
            <div>
              <div class="text-[11px] text-slate-400">目前本局編號</div>
              <div class="font-mono text-base font-bold text-sky-300 mt-0.5">${currentCode || '舊版存檔無編號'}</div>
            </div>
            <button id="btn-copy-code" ${currentCode ? '' : 'disabled'} class="px-3 py-1.5 rounded-lg bg-surface-700 hover:bg-surface-600 disabled:opacity-40 text-xs font-medium text-slate-100 transition">
              複製題號
            </button>
          </div>

          <div>
            <label for="input-puzzle-code" class="block text-xs font-medium text-slate-300 mb-1.5">輸入題號開啟對局</label>
            <div class="flex gap-2">
              <input id="input-puzzle-code" type="text" placeholder="例如 C-M-482913" class="flex-1 bg-surface-950 border border-slate-700 rounded-lg px-3 py-2 font-mono text-sm text-white uppercase focus:outline-none focus:ring-2 focus:ring-sky-500" />
              <button id="btn-load-code" class="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition shrink-0">
                開啟此局
              </button>
            </div>
            <div id="code-error-msg" class="text-xs text-rose-400 mt-1.5 min-h-[16px]"></div>
            <p class="text-[11px] text-slate-500 mt-1 leading-relaxed">
              格式說明：<span class="font-mono text-slate-400">模式-難度-種子碼</span><br/>
              模式：C (經典) / K (殺手) / A (箭頭) · 難度：E (入門) / M (標準) / H (專家) / X (大師)
            </p>
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#code-modal-close')?.addEventListener('click', closeModal);
  root.querySelector('#code-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target === root.querySelector('#code-modal-backdrop')) closeModal();
  });

  const copyBtn = root.querySelector('#btn-copy-code');
  copyBtn?.addEventListener('click', async () => {
    if (!currentCode) return;
    try {
      await navigator.clipboard.writeText(currentCode);
      copyBtn.textContent = '已複製！';
      setTimeout(() => {
        copyBtn.textContent = '複製題號';
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  });

  const inputEl = /** @type {HTMLInputElement} */ (root.querySelector('#input-puzzle-code'));
  const errorEl = root.querySelector('#code-error-msg');
  const submit = () => {
    const parsed = parsePuzzleCode(inputEl?.value || '');
    if (!parsed) {
      if (errorEl) errorEl.textContent = '題號格式不正確，請輸入如 C-M-482913 或 K-H-739204';
      return;
    }
    closeModal();
    onLoadCode(parsed);
  };

  root.querySelector('#btn-load-code')?.addEventListener('click', submit);
  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
  inputEl?.focus();
}

/**
 * 雲端帳號登入 / 同步狀態彈窗
 */
export function openCloudAuthModal(syncState, handlers = {}) {
  const root = modalRoot();
  if (!root) return;

  const user = syncState.user;
  const lastSyncStr = syncState.lastSyncAt
    ? syncState.lastSyncAt.toLocaleTimeString('zh-TW', { hour12: false })
    : '尚未同步';

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" id="cloud-modal-backdrop">
      <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-white">雲端跨裝置存檔</h2>
            <p class="text-xs text-slate-400 mt-0.5">本機離線可隨時遊玩，登入後自動同步至 Firestore</p>
          </div>
          <button id="cloud-modal-close" class="text-slate-400 hover:text-white text-lg px-2">✕</button>
        </div>

        <div class="p-5 space-y-4 text-xs">
          ${
            user
              ? `
            <div class="bg-surface-800/70 border border-slate-700/80 rounded-xl p-3.5 space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="text-slate-400">登入帳號</span>
                <span class="font-semibold text-white">${user.displayName || user.email || 'Google 玩家'}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-slate-400">存檔路徑</span>
                <span class="font-mono text-[11px] text-sky-300">users/${user.uid.slice(0, 6)}.../saves/${syncState.slotId}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-slate-400">同步狀態</span>
                <span class="text-emerald-300 font-medium">${syncState.syncStatus}（${lastSyncStr}）</span>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <button id="btn-sync-now" class="py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition">
                立即同步至雲端
              </button>
              <button id="btn-sign-out" class="py-2.5 px-3 rounded-xl bg-surface-800 hover:bg-surface-700 border border-slate-700 text-slate-200 font-medium transition">
                登出（訪客模式）
              </button>
            </div>
          `
              : `
            <div class="bg-surface-800/60 border border-slate-700/70 rounded-xl p-4 text-slate-300 leading-relaxed">
              目前為 <strong class="text-white">訪客模式</strong>：您的解題進度、筆記與最佳紀錄已安全保存在本機裝置中。登入 Google 帳號後即可跨電腦、平板與手機同步存檔！
            </div>
            <div id="cloud-auth-error" class="text-rose-400 text-xs min-h-[16px]"></div>
            <button id="btn-google-signin" class="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg">
              <span>使用 Google 帳號登入並開啟同步</span>
            </button>
          `
          }
        </div>
      </div>
    </div>
  `;

  root.querySelector('#cloud-modal-close')?.addEventListener('click', closeModal);
  root.querySelector('#cloud-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target === root.querySelector('#cloud-modal-backdrop')) closeModal();
  });

  root.querySelector('#btn-google-signin')?.addEventListener('click', async () => {
    const errEl = root.querySelector('#cloud-auth-error');
    try {
      await handlers.onSignIn?.();
      closeModal();
    } catch (err) {
      if (errEl) errEl.textContent = err?.message || '登入失敗，請稍後再試';
    }
  });

  root.querySelector('#btn-sync-now')?.addEventListener('click', async () => {
    await handlers.onSyncNow?.();
    closeModal();
  });

  root.querySelector('#btn-sign-out')?.addEventListener('click', async () => {
    await handlers.onSignOut?.();
    closeModal();
  });
}

/**
 * 訪客登入後詢問是否上傳本機進度至雲端
 */
export function openGuestUploadModal({ localSummary, onUpload, onSkip }) {
  const root = modalRoot();
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800">
          <h2 class="text-base font-bold text-white">上傳訪客本機進度？</h2>
          <p class="text-xs text-slate-400 mt-0.5">您的雲端尚無存檔，偵測到本機有未同步的遊玩進度</p>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <div class="bg-surface-800/70 border border-slate-700 rounded-xl p-3.5 space-y-1 text-slate-300">
            <div>模式：<strong class="text-white">${localSummary.modeLabel}</strong>（題號 <span class="font-mono text-sky-300">${localSummary.code}</span>）</div>
            <div>已填格數：<strong class="text-white">${localSummary.filledCount}</strong> 格 ｜ 耗時：<strong class="text-white font-mono">${localSummary.timeLabel}</strong></div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <button id="btn-guest-upload" class="py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition">
              上傳為雲端存檔
            </button>
            <button id="btn-guest-skip" class="py-2.5 px-3 rounded-xl bg-surface-800 hover:bg-surface-700 border border-slate-700 text-slate-200 transition">
              暫不上傳
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#btn-guest-upload')?.addEventListener('click', async () => {
    closeModal();
    await onUpload?.();
  });
  root.querySelector('#btn-guest-skip')?.addEventListener('click', () => {
    closeModal();
    onSkip?.();
  });
}

/**
 * 雲端與本機進度衝突選擇彈窗
 */
export function openSyncConflictModal({ cloudSummary, localSummary, onChooseCloud, onChooseLocal }) {
  const root = modalRoot();
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-surface-900 border border-slate-700 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-800">
          <h2 class="text-base font-bold text-white">偵測到本機與雲端進度不同</h2>
          <p class="text-xs text-slate-400 mt-0.5">為避免新進度被舊存檔覆蓋，請選擇要保留哪一份存檔</p>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="bg-surface-800/70 border border-sky-500/40 rounded-xl p-3.5 space-y-1.5">
              <div class="font-bold text-sky-300">☁️ 雲端存檔 (Rev ${cloudSummary.revision})</div>
              <div class="text-slate-200">${cloudSummary.modeLabel} · <span class="font-mono">${cloudSummary.code}</span></div>
              <div class="text-slate-400">已填 ${cloudSummary.filledCount} 格 · 耗時 ${cloudSummary.timeLabel}</div>
              <div class="text-[11px] text-slate-500">${cloudSummary.updatedAt}</div>
              <button id="btn-choose-cloud" class="mt-2 w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition">
                採用雲端存檔
              </button>
            </div>

            <div class="bg-surface-800/70 border border-amber-500/40 rounded-xl p-3.5 space-y-1.5">
              <div class="font-bold text-amber-300">💻 本機存檔</div>
              <div class="text-slate-200">${localSummary.modeLabel} · <span class="font-mono">${localSummary.code}</span></div>
              <div class="text-slate-400">已填 ${localSummary.filledCount} 格 · 耗時 ${localSummary.timeLabel}</div>
              <div class="text-[11px] text-slate-500">${localSummary.updatedAt}</div>
              <button id="btn-choose-local" class="mt-2 w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition">
                以本機覆蓋雲端
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#btn-choose-cloud')?.addEventListener('click', () => {
    closeModal();
    onChooseCloud?.();
  });
  root.querySelector('#btn-choose-local')?.addEventListener('click', async () => {
    closeModal();
    await onChooseLocal?.();
  });
}
