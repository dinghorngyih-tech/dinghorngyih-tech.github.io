import { storage as gameStorage } from './storage.js';
import { createChessPieceSvg } from './chessPieces.js';
/**
 * 四合一小遊戲合集 — 核心邏輯與畫面互動 (app.js)
 * ------------------------------------------------------------
 * - 所有 DOM 建立與文字更新皆使用 createElement / textContent，
 *   完全避免 innerHTML / outerHTML / document.write / eval。
 * - 透過 storage.js 管理本機存檔，並以防抖 (debounce) 寫入。
 * - 數獨產生與西洋棋 AI 搜尋交由 worker.js 背景執行緒運算。
 */
(function () {
  'use strict';

  /* ==================== 共用工具 ==================== */

  function byId(id) {
    return document.getElementById(id);
  }

  function clearEl(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function showBanner(text, kind) {
    const banner = byId('status-banner');
    if (!text) {
      banner.className = 'status-banner hidden';
      banner.textContent = '';
      return;
    }
    banner.textContent = text;
    banner.className = 'status-banner' + (kind ? ' ' + kind : '');
  }

  function shuffleArray(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  /* ==================== Web Worker 管理 ==================== */

  const workerBridge = (() => {
    let worker = null;
    let seq = 0;
    const pending = new Map();

    function ensureWorker() {
      if (worker) return worker;
      try {
        worker = new Worker('./src/worker.js');
        worker.addEventListener('message', (event) => {
          const msg = event.data;
          if (!msg || typeof msg !== 'object') return;
          const entry = pending.get(msg.id);
          if (!entry) return;
          pending.delete(msg.id);
          entry.resolve(msg.payload);
        });
        worker.addEventListener('error', () => {
          showBanner('背景運算 Worker 載入失敗，請確認以 HTTP 伺服器開啟本網頁。', 'error');
          pending.forEach((entry) => entry.reject(new Error('worker-error')));
          pending.clear();
        });
      } catch (_err) {
        showBanner('目前環境無法啟動 Web Worker，請透過 localhost 或網站部署環境開啟。', 'error');
        return null;
      }
      return worker;
    }

    function request(type, payload) {
      const w = ensureWorker();
      if (!w) return Promise.reject(new Error('worker-unavailable'));
      seq += 1;
      const id = seq;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        w.postMessage({ id, type, payload });
      });
    }

    return { request };
  })();

  /* ==================== 存檔與主題 ==================== */

  const storage = gameStorage;
  storage.onNotice = (msg, kind) => showBanner(msg, kind);
  storage.init();
  const state = storage.getData();

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    byId('btn-theme').textContent = t === 'dark' ? '淺色' : '深色';
    state.theme = t;
  }

  function renderSaveMeta() {
    const meta = storage.getMeta();
    const box = byId('save-meta');
    clearEl(box);
    box.appendChild(createEl('div', '', '結構版本 (schemaVersion)：' + meta.schemaVersion));
    box.appendChild(createEl('div', '', '存檔修訂次 (revision)：' + meta.revision));
    box.appendChild(createEl('div', '', '最後更新 (updatedAt)：' + meta.updatedAt));
    box.appendChild(createEl('div', '', '儲存方式：' + meta.storageMode));
  }

  /* ==================== 大廳與導覽 ==================== */

  const GAME_CARDS = [
    {
      id: 'sudoku',
      icon: '9',
      title: '數獨（Sudoku）',
      desc: '三種難度隨機產生唯一解題目，支援筆記模式、衝突標記、提示與自動存檔。',
      tags: ['單人益智', 'Web Worker', '自動存檔']
    },
    {
      id: 'chemistry',
      icon: 'He',
      title: '化學元素配對',
      desc: '將元素符號與繁體中文名稱配對，翻牌成功後解鎖元素小百科知識卡片。',
      tags: ['記憶配對', '三段關卡', '科學學習']
    },
    {
      id: 'chess',
      icon: '♔',
      title: '西洋棋（Chess）',
      desc: '完整標準規則（易位、吃過路兵、升變），可單人對 AI 或雙人本機對戰。',
      tags: ['單人 AI', '雙人對戰', '棋譜紀錄']
    },
    {
      id: 'g2048',
      icon: '2K',
      title: '2048 數字益智',
      desc: '滑動合併相同數字方塊，支援鍵盤方向鍵、WASD、觸控滑動與一步悔棋。',
      tags: ['休閒益智', '觸控支援', '最佳紀錄']
    }
  ];

  let activeGame = 'hub';

  function renderHub() {
    const grid = byId('hub-grid');
    clearEl(grid);
    GAME_CARDS.forEach((item) => {
      const card = createEl('article', 'card hub-card');
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', '開啟' + item.title);
      card.appendChild(createEl('div', 'hub-card-icon', item.icon));
      card.appendChild(createEl('h3', '', item.title));
      card.appendChild(createEl('p', '', item.desc));
      const tags = createEl('div', 'hub-card-tags');
      item.tags.forEach((t) => tags.appendChild(createEl('span', 'tag', t)));
      card.appendChild(tags);
      const go = createEl('button', 'btn btn-primary', '開始遊玩');
      go.type = 'button';
      go.addEventListener('click', (e) => {
        e.stopPropagation();
        switchGame(item.id);
      });
      card.appendChild(go);
      card.addEventListener('click', () => switchGame(item.id));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          switchGame(item.id);
        }
      });
      grid.appendChild(card);
    });

    const stats = byId('hub-stats');
    clearEl(stats);
    const items = [
      ['數獨完成局數', String(state.sudoku.wins)],
      ['化學配對通關', String(state.chemistry.wins)],
      ['西洋棋總勝場', String(state.chess.winsWhite + state.chess.winsBlack)],
      ['2048 最高分', String(state.g2048.bestScore)]
    ];
    items.forEach(([label, val]) => {
      const box = createEl('div', 'hub-stat-item');
      box.appendChild(createEl('div', 'hub-stat-val', val));
      box.appendChild(createEl('div', 'hub-stat-label', label));
      stats.appendChild(box);
    });
  }

  function switchGame(gameId) {
    const allowed = new Set(['hub', 'sudoku', 'chemistry', 'chess', 'g2048']);
    activeGame = allowed.has(gameId) ? gameId : 'hub';
    state.activeGame = activeGame;
    storage.scheduleSave();

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.game === activeGame);
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('hidden', sec.id !== 'view-' + activeGame);
    });

    if (activeGame === 'hub') {
      renderHub();
    } else if (activeGame === 'sudoku') {
      sudoku.onShow();
    } else if (activeGame === 'chemistry') {
      chemistry.onShow();
    } else if (activeGame === 'chess') {
      chess.onShow();
    } else if (activeGame === 'g2048') {
      g2048.onShow();
    }
  }

  /* ==================== 遊戲一：數獨 ==================== */

  const sudoku = (() => {
    let puzzle = new Array(81).fill(0);
    let solution = new Array(81).fill(0);
    let values = new Array(81).fill(0);
    let notes = Array.from({ length: 81 }, () => []);
    let selectedIdx = -1;
    let noteMode = false;
    let mistakes = 0;
    let hintsLeft = 3;
    let elapsedSec = 0;
    let timerId = null;
    let completed = false;
    let initialized = false;
    let generating = false;

    function buildNumpad() {
      const pad = byId('sudoku-numpad');
      if (pad.childElementCount > 0) return;
      for (let n = 1; n <= 9; n += 1) {
        const btn = createEl('button', 'btn numpad-btn', String(n));
        btn.type = 'button';
        btn.addEventListener('click', () => enterNumber(n));
        pad.appendChild(btn);
      }
    }

    function stopTimer() {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      stopTimer();
      timerId = setInterval(() => {
        if (activeGame !== 'sudoku' || completed || generating) return;
        elapsedSec += 1;
        byId('sudoku-time').textContent = formatTime(elapsedSec);
        if (elapsedSec % 5 === 0) persistBoard();
      }, 1000);
    }

    function persistBoard() {
      if (completed || solution[0] === 0) {
        state.sudoku.board = null;
      } else {
        state.sudoku.board = {
          difficulty: byId('sudoku-difficulty').value,
          puzzle: puzzle.slice(),
          solution: solution.slice(),
          values: values.slice(),
          notes: notes.map((a) => a.slice()),
          mistakes,
          hintsLeft,
          elapsedSec
        };
      }
      storage.scheduleSave();
    }

    function updateMeta() {
      byId('sudoku-time').textContent = formatTime(elapsedSec);
      byId('sudoku-mistakes').textContent = mistakes + '/3';
      byId('sudoku-hints').textContent = String(hintsLeft);
      byId('sudoku-wins').textContent = String(state.sudoku.wins);
      byId('sudoku-best').textContent = state.sudoku.bestTimeSec
        ? formatTime(state.sudoku.bestTimeSec)
        : '--:--';
    }

    function hasConflict(idx, val) {
      if (!val) return false;
      const r = Math.floor(idx / 9);
      const c = idx % 9;
      for (let i = 0; i < 9; i += 1) {
        const rIdx = r * 9 + i;
        if (rIdx !== idx && values[rIdx] === val) return true;
        const cIdx = i * 9 + c;
        if (cIdx !== idx && values[cIdx] === val) return true;
      }
      const br = Math.floor(r / 3) * 3;
      const bc = Math.floor(c / 3) * 3;
      for (let dr = 0; dr < 3; dr += 1) {
        for (let dc = 0; dc < 3; dc += 1) {
          const bIdx = (br + dr) * 9 + (bc + dc);
          if (bIdx !== idx && values[bIdx] === val) return true;
        }
      }
      return false;
    }

    function renderBoard() {
      const board = byId('sudoku-board');
      clearEl(board);
      const selRow = selectedIdx >= 0 ? Math.floor(selectedIdx / 9) : -1;
      const selCol = selectedIdx >= 0 ? selectedIdx % 9 : -1;
      const selBox = selectedIdx >= 0 ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;
      const selVal = selectedIdx >= 0 ? values[selectedIdx] : 0;

      for (let i = 0; i < 81; i += 1) {
        const r = Math.floor(i / 9);
        const c = i % 9;
        const box = Math.floor(r / 3) * 3 + Math.floor(c / 3);
        const classes = ['sudoku-cell'];
        if (c === 2 || c === 5) classes.push('box-right');
        if (r === 2 || r === 5) classes.push('box-bottom');
        if (puzzle[i] !== 0) classes.push('given');
        else if (values[i] !== 0) classes.push('user-val');

        if (i === selectedIdx) classes.push('selected');
        else if (selectedIdx >= 0 && (r === selRow || c === selCol || box === selBox)) classes.push('related');

        if (selVal !== 0 && values[i] === selVal && i !== selectedIdx) classes.push('same-num');
        if (values[i] !== 0 && puzzle[i] === 0 && (values[i] !== solution[i] || hasConflict(i, values[i]))) {
          classes.push('error');
        }

        const cell = createEl('button', classes.join(' '));
        cell.type = 'button';
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', '第' + (r + 1) + '列第' + (c + 1) + '欄');
        if (values[i] !== 0) {
          cell.textContent = String(values[i]);
        } else if (notes[i] && notes[i].length > 0) {
          const noteGrid = createEl('span', 'sudoku-notes');
          for (let n = 1; n <= 9; n += 1) {
            noteGrid.appendChild(createEl('span', '', notes[i].includes(n) ? String(n) : ''));
          }
          cell.appendChild(noteGrid);
        }

        cell.addEventListener('click', () => {
          selectedIdx = i;
          renderBoard();
        });
        board.appendChild(cell);
      }
      updateMeta();
    }

    function checkWin() {
      for (let i = 0; i < 81; i += 1) {
        if (values[i] !== solution[i]) return false;
      }
      completed = true;
      stopTimer();
      state.sudoku.wins += 1;
      if (state.sudoku.bestTimeSec === null || elapsedSec < state.sudoku.bestTimeSec) {
        state.sudoku.bestTimeSec = elapsedSec;
      }
      state.sudoku.board = null;
      storage.scheduleSave();
      byId('sudoku-message').textContent = '恭喜完成數獨！總耗時 ' + formatTime(elapsedSec) + '。';
      showBanner('數獨通關！耗時 ' + formatTime(elapsedSec), 'success');
      updateMeta();
      return true;
    }

    function enterNumber(num) {
      if (completed || generating || selectedIdx < 0 || puzzle[selectedIdx] !== 0) return;
      if (noteMode) {
        const list = notes[selectedIdx];
        const pos = list.indexOf(num);
        if (pos >= 0) list.splice(pos, 1);
        else {
          list.push(num);
          list.sort((a, b) => a - b);
        }
        values[selectedIdx] = 0;
        renderBoard();
        persistBoard();
        return;
      }

      values[selectedIdx] = num;
      notes[selectedIdx] = [];
      if (num !== solution[selectedIdx]) {
        mistakes += 1;
        byId('sudoku-message').textContent = '這個數字好像不太對，再檢查一下！';
        if (mistakes >= 3) {
          completed = true;
          stopTimer();
          state.sudoku.board = null;
          byId('sudoku-message').textContent = '錯誤次數已達 3 次，請按「新局」重新挑戰！';
          showBanner('數獨失敗（錯誤 3/3），已準備好讓你再開新局。', 'error');
        }
      } else {
        byId('sudoku-message').textContent = '填入正確！';
        checkWin();
      }
      renderBoard();
      persistBoard();
    }

    function eraseCell() {
      if (completed || generating || selectedIdx < 0 || puzzle[selectedIdx] !== 0) return;
      values[selectedIdx] = 0;
      notes[selectedIdx] = [];
      renderBoard();
      persistBoard();
    }

    function giveHint() {
      if (completed || generating || hintsLeft <= 0) return;
      let target = selectedIdx;
      if (target < 0 || puzzle[target] !== 0 || values[target] === solution[target]) {
        target = values.findIndex((v, idx) => v !== solution[idx]);
      }
      if (target < 0) return;
      values[target] = solution[target];
      notes[target] = [];
      selectedIdx = target;
      hintsLeft -= 1;
      byId('sudoku-message').textContent = '已為你填入一格提示！';
      checkWin();
      renderBoard();
      persistBoard();
    }

    async function newGame() {
      const diff = byId('sudoku-difficulty').value;
      state.sudoku.difficulty = diff;
      generating = true;
      completed = false;
      stopTimer();
      byId('sudoku-new').disabled = true;
      byId('sudoku-message').textContent = '背景運算產生唯一解題目中…';

      try {
        const res = await workerBridge.request('generateSudoku', { difficulty: diff });
        puzzle = res.puzzle;
        solution = res.solution;
        values = puzzle.slice();
        notes = Array.from({ length: 81 }, () => []);
        selectedIdx = values.indexOf(0);
        mistakes = 0;
        hintsLeft = 3;
        elapsedSec = 0;
        byId('sudoku-message').textContent = '題目已就緒！點選空格即可作答。';
        renderBoard();
        persistBoard();
        startTimer();
      } catch (_err) {
        byId('sudoku-message').textContent = '產生題目失敗，請重新嘗試。';
      } finally {
        generating = false;
        byId('sudoku-new').disabled = false;
      }
    }

    function init() {
      if (initialized) return;
      initialized = true;
      buildNumpad();
      byId('sudoku-difficulty').value = state.sudoku.difficulty || 'medium';
      byId('sudoku-new').addEventListener('click', newGame);
      byId('sudoku-erase').addEventListener('click', eraseCell);
      byId('sudoku-hint').addEventListener('click', giveHint);
      byId('sudoku-note-toggle').addEventListener('click', () => {
        noteMode = !noteMode;
        const btn = byId('sudoku-note-toggle');
        btn.classList.toggle('active', noteMode);
        btn.setAttribute('aria-pressed', String(noteMode));
        btn.textContent = noteMode ? '筆記模式：開' : '筆記模式：關';
      });

      if (state.sudoku.board) {
        const b = state.sudoku.board;
        byId('sudoku-difficulty').value = b.difficulty;
        puzzle = b.puzzle.slice();
        solution = b.solution.slice();
        values = b.values.slice();
        notes = b.notes.map((a) => a.slice());
        mistakes = b.mistakes;
        hintsLeft = b.hintsLeft;
        elapsedSec = b.elapsedSec;
        selectedIdx = values.indexOf(0);
        byId('sudoku-message').textContent = '已恢復上次未完成的數獨進度。';
        renderBoard();
        startTimer();
      } else {
        newGame();
      }
    }

    function onShow() {
      init();
      startTimer();
    }

    function onKey(e) {
      if (activeGame !== 'sudoku' || completed || generating) return false;
      if (e.key >= '1' && e.key <= '9') {
        enterNumber(Number(e.key));
        return true;
      }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        eraseCell();
        return true;
      }
      if (selectedIdx >= 0) {
        if (e.key === 'ArrowRight') { selectedIdx = (selectedIdx + 1) % 81; renderBoard(); return true; }
        if (e.key === 'ArrowLeft') { selectedIdx = (selectedIdx + 80) % 81; renderBoard(); return true; }
        if (e.key === 'ArrowDown') { selectedIdx = (selectedIdx + 9) % 81; renderBoard(); return true; }
        if (e.key === 'ArrowUp') { selectedIdx = (selectedIdx + 72) % 81; renderBoard(); return true; }
      }
      return false;
    }

    return { onShow, onKey };
  })();

  /* ==================== 遊戲二：化學元素配對 ==================== */

  const chemistry = (() => {
    const ELEMENTS = [
      { z: 1, sym: 'H', name: '氫', cat: '非金屬', fact: '宇宙中最豐富的元素，也是最輕的氣體，是構成水分子的關鍵成分。' },
      { z: 2, sym: 'He', name: '氦', cat: '惰性氣體', fact: '極為穩定且不可燃，常用於氣球、核磁共振儀器的超導冷卻。' },
      { z: 6, sym: 'C', name: '碳', cat: '非金屬', fact: '所有有機生命的基礎，能形成鑽石與石墨等截然不同的同素異形體。' },
      { z: 7, sym: 'N', name: '氮', cat: '非金屬', fact: '佔地球大氣約 78%，也是蛋白質與 DNA 的重要組成元素。' },
      { z: 8, sym: 'O', name: '氧', cat: '非金屬', fact: '生物呼吸與燃燒反應不可或缺，佔地球大氣約 21%。' },
      { z: 11, sym: 'Na', name: '鈉', cat: '鹼金屬', fact: '性質非常活潑，與氯結合形成我們日常食用的氯化鈉（食鹽）。' },
      { z: 12, sym: 'Mg', name: '鎂', cat: '鹼土金屬', fact: '燃燒時會發出刺眼白光，且是植物葉綠素分子的核心元素。' },
      { z: 13, sym: 'Al', name: '鋁', cat: '金屬', fact: '地殼中含量最高的金屬元素，質輕且耐腐蝕，廣泛用於航太與罐材。' },
      { z: 14, sym: 'Si', name: '矽', cat: '類金屬', fact: '現代半導體晶片、太陽能板與玻璃工業不可或缺的核心材料。' },
      { z: 17, sym: 'Cl', name: '氯', cat: '鹵素', fact: '常溫下為黃綠色氣體，廣泛應用於飲用水消毒與化學合成。' },
      { z: 26, sym: 'Fe', name: '鐵', cat: '過渡金屬', fact: '地核與鋼鐵工業的主角，也存在於人體血紅素中負責攜帶氧氣。' },
      { z: 29, sym: 'Cu', name: '銅', cat: '過渡金屬', fact: '導電與導熱性極佳，是人類最早使用的金屬之一，常見於電線與合金。' }
    ];

    let deck = [];
    let flipped = [];
    let matchedCount = 0;
    let totalPairs = 8;
    let moves = 0;
    let elapsedSec = 0;
    let timerId = null;
    let locked = false;
    let initialized = false;

    function stopTimer() {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      stopTimer();
      timerId = setInterval(() => {
        if (activeGame !== 'chemistry' || matchedCount === totalPairs) return;
        elapsedSec += 1;
        byId('chem-time').textContent = formatTime(elapsedSec);
      }, 1000);
    }

    function updateMeta() {
      byId('chem-pairs').textContent = matchedCount + '/' + totalPairs;
      byId('chem-moves').textContent = String(moves);
      byId('chem-time').textContent = formatTime(elapsedSec);
      byId('chem-wins').textContent = String(state.chemistry.wins);
      byId('chem-best-moves').textContent = state.chemistry.bestMoves
        ? String(state.chemistry.bestMoves) + ' 步'
        : '--';
    }

    function showFact(el) {
      const box = byId('chem-fact');
      clearEl(box);
      box.appendChild(createEl('p', 'fact-title', el.sym + ' · ' + el.name + '（原子序 ' + el.z + '）'));
      box.appendChild(createEl('p', '', '分類：' + el.cat));
      box.appendChild(createEl('p', '', el.fact));
    }

    function renderDeck() {
      const board = byId('chem-board');
      clearEl(board);
      board.className = 'chem-board' + (totalPairs === 12 ? ' cols-6' : '');

      deck.forEach((card, idx) => {
        const isOpen = card.matched || flipped.includes(idx);
        const btn = createEl('button', 'chem-card' + (card.matched ? ' matched' : isOpen ? ' flipped' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-label', isOpen ? card.label : '未翻開的元素卡片');
        if (isOpen) {
          if (card.kind === 'sym') {
            btn.appendChild(createEl('span', 'chem-num', '#' + card.el.z));
            btn.appendChild(createEl('span', 'chem-symbol', card.el.sym));
          } else {
            btn.appendChild(createEl('span', 'chem-name', card.el.name));
            btn.appendChild(createEl('span', 'chem-cat', card.el.cat));
          }
        } else {
          btn.textContent = '?';
        }
        btn.addEventListener('click', () => flipCard(idx));
        board.appendChild(btn);
      });
      updateMeta();
    }

    function flipCard(idx) {
      if (locked || deck[idx].matched || flipped.includes(idx)) return;
      flipped.push(idx);
      renderDeck();
      if (flipped.length < 2) return;

      moves += 1;
      const [aIdx, bIdx] = flipped;
      const a = deck[aIdx];
      const b = deck[bIdx];

      if (a.el.z === b.el.z && a.kind !== b.kind) {
        a.matched = true;
        b.matched = true;
        matchedCount += 1;
        flipped = [];
        showFact(a.el);
        if (matchedCount === totalPairs) {
          stopTimer();
          state.chemistry.wins += 1;
          if (state.chemistry.bestMoves === null || moves < state.chemistry.bestMoves) {
            state.chemistry.bestMoves = moves;
          }
          storage.scheduleSave();
          showBanner('化學元素配對通關！共花費 ' + moves + ' 步，耗時 ' + formatTime(elapsedSec), 'success');
        }
        renderDeck();
      } else {
        locked = true;
        updateMeta();
        setTimeout(() => {
          flipped = [];
          locked = false;
          renderDeck();
        }, 720);
      }
    }

    function newGame() {
      totalPairs = Number(byId('chem-level').value) || 8;
      state.chemistry.level = totalPairs;
      storage.scheduleSave();

      const chosen = shuffleArray(ELEMENTS).slice(0, totalPairs);
      const cards = [];
      chosen.forEach((el) => {
        cards.push({ el, kind: 'sym', label: el.sym, matched: false });
        cards.push({ el, kind: 'name', label: el.name, matched: false });
      });
      deck = shuffleArray(cards);
      flipped = [];
      matchedCount = 0;
      moves = 0;
      elapsedSec = 0;
      locked = false;

      const box = byId('chem-fact');
      clearEl(box);
      box.appendChild(createEl('p', 'fact-placeholder', '配對「元素符號」與對應的「中文名稱／原子序」，成功後會顯示該元素的趣味知識！'));

      renderDeck();
      startTimer();
    }

    function init() {
      if (initialized) return;
      initialized = true;
      byId('chem-level').value = String(state.chemistry.level || 8);
      byId('chem-new').addEventListener('click', newGame);
      byId('chem-level').addEventListener('change', newGame);
      newGame();
    }

    function onShow() {
      init();
      startTimer();
    }

    return { onShow };
  })();

  /* ==================== 遊戲三：西洋棋 ==================== */

  const chess = (() => {
    const GLYPHS = {
      K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
      k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
    };

    const INIT_BOARD = [
      'r','n','b','q','k','b','n','r',
      'p','p','p','p','p','p','p','p',
      null,null,null,null,null,null,null,null,
      null,null,null,null,null,null,null,null,
      null,null,null,null,null,null,null,null,
      null,null,null,null,null,null,null,null,
      'P','P','P','P','P','P','P','P',
      'R','N','B','Q','K','B','N','R'
    ];

    let game = null;
    let history = [];
    let moveLabels = [];
    let capturedByW = [];
    let capturedByB = [];
    let selectedSq = -1;
    let legalTargets = [];
    let lastMove = null;
    let flipped = false;
    let thinking = false;
    let gameOver = false;
    let initialized = false;

    function cloneState(st) {
      return {
        board: st.board.slice(),
        turn: st.turn,
        castling: {
          wK: st.castling.wK,
          wQ: st.castling.wQ,
          bK: st.castling.bK,
          bQ: st.castling.bQ
        },
        enPassant: st.enPassant
      };
    }

    function isWhite(p) {
      return Boolean(p && p === p.toUpperCase());
    }

    function pieceColor(p) {
      if (!p) return null;
      return isWhite(p) ? 'w' : 'b';
    }

    function inBounds(r, c) {
      return r >= 0 && r < 8 && c >= 0 && c < 8;
    }

    function findKing(board, color) {
      const target = color === 'w' ? 'K' : 'k';
      return board.indexOf(target);
    }

    function isAttacked(board, sq, byColor) {
      const r = Math.floor(sq / 8);
      const c = sq % 8;
      const pawnDir = byColor === 'w' ? 1 : -1;
      const pawnChar = byColor === 'w' ? 'P' : 'p';
      for (const dc of [-1, 1]) {
        const pr = r + pawnDir;
        const pc = c + dc;
        if (inBounds(pr, pc) && board[pr * 8 + pc] === pawnChar) return true;
      }
      const nChar = byColor === 'w' ? 'N' : 'n';
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr * 8 + nc] === nChar) return true;
      }
      const kChar = byColor === 'w' ? 'K' : 'k';
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && board[nr * 8 + nc] === kChar) return true;
        }
      }
      const rChar = byColor === 'w' ? 'R' : 'r';
      const qChar = byColor === 'w' ? 'Q' : 'q';
      for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const p = board[nr * 8 + nc];
          if (p) {
            if (p === rChar || p === qChar) return true;
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      const bChar = byColor === 'w' ? 'B' : 'b';
      for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const p = board[nr * 8 + nc];
          if (p) {
            if (p === bChar || p === qChar) return true;
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      return false;
    }

    function applyMove(st, move) {
      const next = cloneState(st);
      const { from, to, promo, castle, epCapture } = move;
      const p = next.board[from];
      const color = pieceColor(p);

      next.board[from] = null;
      if (epCapture !== null && epCapture !== undefined) {
        next.board[epCapture] = null;
      }
      next.board[to] = promo ? (color === 'w' ? promo.toUpperCase() : promo.toLowerCase()) : p;

      if (castle === 'K') {
        const row = color === 'w' ? 7 : 0;
        next.board[row * 8 + 5] = next.board[row * 8 + 7];
        next.board[row * 8 + 7] = null;
      } else if (castle === 'Q') {
        const row = color === 'w' ? 7 : 0;
        next.board[row * 8 + 3] = next.board[row * 8 + 0];
        next.board[row * 8 + 0] = null;
      }

      if (p === 'K') { next.castling.wK = false; next.castling.wQ = false; }
      if (p === 'k') { next.castling.bK = false; next.castling.bQ = false; }
      if (from === 56 || to === 56) next.castling.wQ = false;
      if (from === 63 || to === 63) next.castling.wK = false;
      if (from === 0 || to === 0) next.castling.bQ = false;
      if (from === 7 || to === 7) next.castling.bK = false;

      next.enPassant = null;
      if (p.toLowerCase() === 'p' && Math.abs(Math.floor(to / 8) - Math.floor(from / 8)) === 2) {
        next.enPassant = (from + to) / 2;
      }
      next.turn = color === 'w' ? 'b' : 'w';
      return next;
    }

    function legalMovesFor(st, color) {
      const enemy = color === 'w' ? 'b' : 'w';
      const pseudo = [];
      const b = st.board;

      for (let i = 0; i < 64; i += 1) {
        const p = b[i];
        if (!p || pieceColor(p) !== color) continue;
        const type = p.toLowerCase();
        const r = Math.floor(i / 8);
        const c = i % 8;

        if (type === 'p') {
          const dir = color === 'w' ? -1 : 1;
          const startRow = color === 'w' ? 6 : 1;
          const promoRow = color === 'w' ? 0 : 7;
          const f1 = (r + dir) * 8 + c;
          if (inBounds(r + dir, c) && !b[f1]) {
            if (r + dir === promoRow) pseudo.push({ from: i, to: f1, promo: 'q' });
            else {
              pseudo.push({ from: i, to: f1 });
              const f2 = (r + dir * 2) * 8 + c;
              if (r === startRow && !b[f2]) pseudo.push({ from: i, to: f2 });
            }
          }
          for (const dc of [-1, 1]) {
            const nr = r + dir;
            const nc = c + dc;
            if (!inBounds(nr, nc)) continue;
            const t = nr * 8 + nc;
            if (b[t] && pieceColor(b[t]) === enemy) {
              if (nr === promoRow) pseudo.push({ from: i, to: t, promo: 'q' });
              else pseudo.push({ from: i, to: t });
            } else if (st.enPassant === t) {
              pseudo.push({ from: i, to: t, epCapture: r * 8 + nc });
            }
          }
        } else if (type === 'n') {
          for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(nr, nc)) continue;
            const t = nr * 8 + nc;
            if (!b[t] || pieceColor(b[t]) === enemy) pseudo.push({ from: i, to: t });
          }
        } else if (type === 'b' || type === 'r' || type === 'q') {
          const dirs = [];
          if (type === 'b' || type === 'q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
          if (type === 'r' || type === 'q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
          for (const [dr, dc] of dirs) {
            let nr = r + dr;
            let nc = c + dc;
            while (inBounds(nr, nc)) {
              const t = nr * 8 + nc;
              if (!b[t]) pseudo.push({ from: i, to: t });
              else {
                if (pieceColor(b[t]) === enemy) pseudo.push({ from: i, to: t });
                break;
              }
              nr += dr;
              nc += dc;
            }
          }
        } else if (type === 'k') {
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr;
              const nc = c + dc;
              if (!inBounds(nr, nc)) continue;
              const t = nr * 8 + nc;
              if (!b[t] || pieceColor(b[t]) === enemy) pseudo.push({ from: i, to: t });
            }
          }
          const row = color === 'w' ? 7 : 0;
          if (r === row && c === 4 && !isAttacked(b, i, enemy)) {
            const canK = color === 'w' ? st.castling.wK : st.castling.bK;
            const canQ = color === 'w' ? st.castling.wQ : st.castling.bQ;
            if (canK && !b[row * 8 + 5] && !b[row * 8 + 6]) {
              if (!isAttacked(b, row * 8 + 5, enemy) && !isAttacked(b, row * 8 + 6, enemy)) {
                pseudo.push({ from: i, to: row * 8 + 6, castle: 'K' });
              }
            }
            if (canQ && !b[row * 8 + 1] && !b[row * 8 + 2] && !b[row * 8 + 3]) {
              if (!isAttacked(b, row * 8 + 3, enemy) && !isAttacked(b, row * 8 + 2, enemy)) {
                pseudo.push({ from: i, to: row * 8 + 2, castle: 'Q' });
              }
            }
          }
        }
      }

      return pseudo.filter((m) => {
        const next = applyMove(st, m);
        const kSq = findKing(next.board, color);
        return kSq !== -1 && !isAttacked(next.board, kSq, enemy);
      });
    }

    function sqName(sq) {
      const files = 'abcdefgh';
      return files[sq % 8] + (8 - Math.floor(sq / 8));
    }

    function evaluateStatus() {
      const color = game.turn;
      const enemy = color === 'w' ? 'b' : 'w';
      const moves = legalMovesFor(game, color);
      const kSq = findKing(game.board, color);
      const inCheck = kSq !== -1 && isAttacked(game.board, kSq, enemy);

      byId('chess-turn').textContent = color === 'w' ? '白方' : '黑方';
      if (moves.length === 0) {
        gameOver = true;
        if (inCheck) {
          const winner = enemy === 'w' ? '白方' : '黑方';
          byId('chess-status').textContent = '將死！' + winner + '勝';
          if (enemy === 'w') state.chess.winsWhite += 1;
          else state.chess.winsBlack += 1;
          storage.scheduleSave();
          showBanner('西洋棋結束：將死！' + winner + '獲勝。', 'success');
        } else {
          byId('chess-status').textContent = '逼和（平手）';
          showBanner('西洋棋結束：逼和（平手）。', '');
        }
      } else if (inCheck) {
        byId('chess-status').textContent = '將軍！';
      } else {
        byId('chess-status').textContent = thinking ? 'AI 思考中…' : '進行中';
      }
      return { inCheck, kSq };
    }

    function render() {
      const { inCheck, kSq } = evaluateStatus();
      const boardEl = byId('chess-board');
      clearEl(boardEl);

      for (let viewIdx = 0; viewIdx < 64; viewIdx += 1) {
        const sq = flipped ? 63 - viewIdx : viewIdx;
        const r = Math.floor(sq / 8);
        const c = sq % 8;
        const classes = ['chess-square', (r + c) % 2 === 0 ? 'light' : 'dark'];
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) classes.push('last-move');
        if (selectedSq === sq) classes.push('selected');
        if (inCheck && sq === kSq) classes.push('in-check');

        const btn = createEl('button', classes.join(' '));
        btn.type = 'button';
        btn.setAttribute('aria-label', sqName(sq));

        const p = game.board[sq];
        if (p) {
          btn.appendChild(createChessPieceSvg(p));
        }

        const isTarget = legalTargets.some((m) => m.to === sq);
        if (isTarget) {
          btn.appendChild(createEl('span', p ? 'legal-ring' : 'legal-dot'));
        }

        btn.addEventListener('click', () => handleSquareClick(sq));
        boardEl.appendChild(btn);
      }

      byId('chess-captured-w').textContent = capturedByW.length ? capturedByW.map((p) => GLYPHS[p]).join(' ') : '無';
      byId('chess-captured-b').textContent = capturedByB.length ? capturedByB.map((p) => GLYPHS[p]).join(' ') : '無';

      const logEl = byId('chess-history');
      clearEl(logEl);
      moveLabels.forEach((lbl) => logEl.appendChild(createEl('li', '', lbl)));

      byId('chess-wins-w').textContent = String(state.chess.winsWhite);
      byId('chess-wins-b').textContent = String(state.chess.winsBlack);
    }

    function commitMove(move) {
      const piece = game.board[move.from];
      const captured = move.epCapture !== undefined ? game.board[move.epCapture] : game.board[move.to];
      history.push({
        game: cloneState(game),
        lastMove,
        capturedByW: capturedByW.slice(),
        capturedByB: capturedByB.slice()
      });

      if (captured) {
        if (isWhite(piece)) capturedByW.push(captured);
        else capturedByB.push(captured);
      }

      const label = (isWhite(piece) ? '白 ' : '黑 ') + GLYPHS[piece] + ' ' + sqName(move.from) + '→' + sqName(move.to);
      moveLabels.push(label);

      game = applyMove(game, move);
      lastMove = { from: move.from, to: move.to };
      selectedSq = -1;
      legalTargets = [];
      render();

      if (!gameOver && byId('chess-mode').value === 'ai' && game.turn === 'b') {
        requestAiMove();
      }
    }

    async function requestAiMove() {
      thinking = true;
      render();
      const diff = Number(byId('chess-difficulty').value) || 2;
      try {
        const res = await workerBridge.request('chessBestMove', { state: cloneState(game), difficulty: diff });
        thinking = false;
        if (res && res.move && !gameOver && game.turn === 'b') {
          commitMove(res.move);
        } else {
          render();
        }
      } catch (_err) {
        thinking = false;
        render();
      }
    }

    function handleSquareClick(sq) {
      if (gameOver || thinking) return;
      if (byId('chess-mode').value === 'ai' && game.turn === 'b') return;

      const matchMove = legalTargets.find((m) => m.to === sq);
      if (matchMove) {
        commitMove(matchMove);
        return;
      }

      const p = game.board[sq];
      if (p && pieceColor(p) === game.turn) {
        selectedSq = sq;
        legalTargets = legalMovesFor(game, game.turn).filter((m) => m.from === sq);
      } else {
        selectedSq = -1;
        legalTargets = [];
      }
      render();
    }

    function undoMove() {
      if (thinking || history.length === 0) return;
      const steps = byId('chess-mode').value === 'ai' && history.length >= 2 ? 2 : 1;
      for (let i = 0; i < steps && history.length > 0; i += 1) {
        const prev = history.pop();
        game = prev.game;
        lastMove = prev.lastMove;
        capturedByW = prev.capturedByW;
        capturedByB = prev.capturedByB;
        moveLabels.pop();
      }
      selectedSq = -1;
      legalTargets = [];
      gameOver = false;
      render();
    }

    function newGame() {
      game = {
        board: INIT_BOARD.slice(),
        turn: 'w',
        castling: { wK: true, wQ: true, bK: true, bQ: true },
        enPassant: null
      };
      history = [];
      moveLabels = [];
      capturedByW = [];
      capturedByB = [];
      selectedSq = -1;
      legalTargets = [];
      lastMove = null;
      thinking = false;
      gameOver = false;
      render();
    }

    function init() {
      if (initialized) return;
      initialized = true;
      byId('chess-mode').value = state.chess.mode || 'ai';
      byId('chess-difficulty').value = String(state.chess.difficulty || 2);
      byId('chess-new').addEventListener('click', newGame);
      byId('chess-undo').addEventListener('click', undoMove);
      byId('chess-flip').addEventListener('click', () => {
        flipped = !flipped;
        render();
      });
      byId('chess-mode').addEventListener('change', () => {
        state.chess.mode = byId('chess-mode').value;
        storage.scheduleSave();
        newGame();
      });
      byId('chess-difficulty').addEventListener('change', () => {
        state.chess.difficulty = Number(byId('chess-difficulty').value) || 2;
        storage.scheduleSave();
      });
      newGame();
    }

    function onShow() {
      init();
    }

    return { onShow };
  })();

  /* ==================== 遊戲四：2048 ==================== */

  const g2048 = (() => {
    let grid = new Array(16).fill(0);
    let score = 0;
    let prevState = null;
    let won2048 = false;
    let initialized = false;
    let touchStartX = 0;
    let touchStartY = 0;

    function addRandomTile() {
      const empties = [];
      for (let i = 0; i < 16; i += 1) {
        if (grid[i] === 0) empties.push(i);
      }
      if (empties.length === 0) return;
      const idx = empties[Math.floor(Math.random() * empties.length)];
      grid[idx] = Math.random() < 0.9 ? 2 : 4;
    }

    function slideLine(line) {
      const nonZero = line.filter((n) => n !== 0);
      const out = [];
      let gained = 0;
      for (let i = 0; i < nonZero.length; i += 1) {
        if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
          const val = nonZero[i] * 2;
          out.push(val);
          gained += val;
          i += 1;
        } else {
          out.push(nonZero[i]);
        }
      }
      while (out.length < 4) out.push(0);
      return { line: out, gained };
    }

    function canMove() {
      for (let r = 0; r < 4; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          const v = grid[r * 4 + c];
          if (v === 0) return true;
          if (c < 3 && grid[r * 4 + c + 1] === v) return true;
          if (r < 3 && grid[(r + 1) * 4 + c] === v) return true;
        }
      }
      return false;
    }

    function persist() {
      state.g2048.score = score;
      state.g2048.grid = grid.slice();
      if (score > state.g2048.bestScore) state.g2048.bestScore = score;
      storage.scheduleSave();
    }

    function render() {
      const board = byId('g2048-board');
      clearEl(board);
      let maxVal = 0;
      for (let i = 0; i < 16; i += 1) {
        const v = grid[i];
        if (v > maxVal) maxVal = v;
        const cls = v === 0 ? 'v0' : v <= 2048 ? 'v' + v : 'vsuper';
        const tile = createEl('div', 'g2048-tile ' + cls, v === 0 ? '' : String(v));
        tile.setAttribute('role', 'gridcell');
        board.appendChild(tile);
      }
      byId('g2048-score').textContent = String(score);
      byId('g2048-best').textContent = String(state.g2048.bestScore);
      byId('g2048-max').textContent = String(maxVal);
      byId('g2048-plays').textContent = String(state.g2048.plays);
      byId('g2048-wins').textContent = String(state.g2048.wins);
      byId('g2048-undo').disabled = prevState === null;
    }

    function move(dir) {
      const backupGrid = grid.slice();
      const backupScore = score;
      const next = new Array(16).fill(0);
      let totalGain = 0;

      for (let i = 0; i < 4; i += 1) {
        const line = [];
        for (let j = 0; j < 4; j += 1) {
          if (dir === 'left') line.push(grid[i * 4 + j]);
          else if (dir === 'right') line.push(grid[i * 4 + (3 - j)]);
          else if (dir === 'up') line.push(grid[j * 4 + i]);
          else if (dir === 'down') line.push(grid[(3 - j) * 4 + i]);
        }
        const res = slideLine(line);
        totalGain += res.gained;
        for (let j = 0; j < 4; j += 1) {
          if (dir === 'left') next[i * 4 + j] = res.line[j];
          else if (dir === 'right') next[i * 4 + (3 - j)] = res.line[j];
          else if (dir === 'up') next[j * 4 + i] = res.line[j];
          else if (dir === 'down') next[(3 - j) * 4 + i] = res.line[j];
        }
      }

      const changed = next.some((val, idx) => val !== grid[idx]);
      if (!changed) return;

      prevState = { grid: backupGrid, score: backupScore };
      grid = next;
      score += totalGain;
      addRandomTile();

      if (!won2048 && grid.includes(2048)) {
        won2048 = true;
        state.g2048.wins += 1;
        byId('g2048-message').textContent = '恭喜達成 2048！你可以繼續挑戰更高分。';
        showBanner('恭喜達成 2048！', 'success');
      } else if (!canMove()) {
        byId('g2048-message').textContent = '沒有可合併的方塊了，按「新局」再來一局！';
        showBanner('2048 遊戲結束！本局分數：' + score, '');
      }

      persist();
      render();
    }

    function undo() {
      if (!prevState) return;
      grid = prevState.grid.slice();
      score = prevState.score;
      prevState = null;
      persist();
      render();
    }

    function newGame() {
      grid = new Array(16).fill(0);
      score = 0;
      prevState = null;
      won2048 = false;
      state.g2048.plays += 1;
      addRandomTile();
      addRandomTile();
      byId('g2048-message').textContent = '使用方向鍵、WASD、觸控滑動或下方按鈕移動方塊。';
      persist();
      render();
    }

    function init() {
      if (initialized) return;
      initialized = true;
      byId('g2048-new').addEventListener('click', newGame);
      byId('g2048-undo').addEventListener('click', undo);
      document.querySelectorAll('.dpad button').forEach((btn) => {
        btn.addEventListener('click', () => move(btn.dataset.dir));
      });

      const wrap = document.querySelector('.g2048-board-wrap');
      wrap.addEventListener('touchstart', (e) => {
        if (!e.touches.length) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      wrap.addEventListener('touchend', (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
        if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
        else move(dy > 0 ? 'down' : 'up');
      }, { passive: true });

      if (state.g2048.grid) {
        grid = state.g2048.grid.slice();
        score = state.g2048.score || 0;
        won2048 = grid.includes(2048);
        render();
      } else {
        newGame();
      }
    }

    function onShow() {
      init();
    }

    function onKey(e) {
      if (activeGame !== 'g2048') return false;
      const map = {
        ArrowUp: 'up', w: 'up', W: 'up',
        ArrowDown: 'down', s: 'down', S: 'down',
        ArrowLeft: 'left', a: 'left', A: 'left',
        ArrowRight: 'right', d: 'right', D: 'right'
      };
      const dir = map[e.key];
      if (!dir) return false;
      move(dir);
      return true;
    }

    return { onShow, onKey };
  })();

  /* ==================== 啟動與全域事件 ==================== */

  function bindGlobalEvents() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        showBanner('', '');
        switchGame(btn.dataset.game);
      });
    });

    byId('btn-theme').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      storage.scheduleSave();
    });

    const saveDialog = byId('save-dialog');
    byId('btn-save-menu').addEventListener('click', () => {
      storage.flush();
      renderSaveMeta();
      if (typeof saveDialog.showModal === 'function') saveDialog.showModal();
    });
    byId('btn-save-close').addEventListener('click', () => {
      if (saveDialog.open) saveDialog.close();
    });

    byId('btn-export-save').addEventListener('click', () => {
      const json = storage.exportJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mini-game-hub-save.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showBanner('已匯出 JSON 存檔。', 'success');
    });

    byId('input-import-save').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        const res = storage.importJson(String(reader.result || ''));
        if (res.ok) {
          showBanner(res.message, 'success');
          window.location.reload();
        } else {
          showBanner(res.message, 'error');
        }
      });
      reader.readAsText(file);
      e.target.value = '';
    });

    byId('btn-reset-save').addEventListener('click', () => {
      storage.resetAll();
      showBanner('已重置所有本機存檔。', '');
      window.location.reload();
    });

    document.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (sudoku.onKey(e) || g2048.onKey(e)) {
        e.preventDefault();
      }
    });
  }

  applyTheme(state.theme);
  bindGlobalEvents();
  if (storage.lastNotice) {
    showBanner(storage.lastNotice, 'error');
  }
  switchGame(state.activeGame || 'hub');
})();
