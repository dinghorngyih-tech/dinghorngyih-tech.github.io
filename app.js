import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCFe9F5C1XLfEgDfgH9eWbe5vupbZVmcFk",
  authDomain: "dingding-board.firebaseapp.com",
  projectId: "dingding-board",
  storageBucket: "dingding-board.firebasestorage.app",
  messagingSenderId: "661689386998",
  appId: "1:661689386998:web:d98048be3c00322d87e9d7",
};

const ADMIN_EMAILS = ["dinghorngyi@gmail.com"];
const ALLOWED_DOMAINS = ["@ms.mingdao.edu.tw"];

function isAllowedUser(email) {
  if (!email) return false;
  const lower = email.toLowerCase();
  return ADMIN_EMAILS.includes(lower) || ALLOWED_DOMAINS.some((d) => lower.endsWith(d));
}

const state = {
  publicAnnouncements: [],
  privateAnnouncements: [],
  passcodeAnnouncements: [],
  countdowns: [],
  selectedCategory: "全部",
  searchQuery: "",
  currentUser: null,
  isAdmin: false,
  passcodeUnlocked: false,
};

const els = {
  boardTitle: document.getElementById("board-title"),
  boardSubtitle: document.getElementById("board-subtitle"),
  lastUpdatedBadge: document.getElementById("last-updated-badge"),
  themeToggle: document.getElementById("theme-toggle"),
  menuToggleBtn: document.getElementById("menu-toggle-btn"),
  headerDrawer: document.getElementById("header-drawer"),
  authHeaderBtn: document.getElementById("auth-header-btn"),
  searchInput: document.getElementById("search-input"),
  categoryFilters: document.getElementById("category-filters"),
  adminToolbar: document.getElementById("admin-toolbar"),
  openPostModalBtn: document.getElementById("open-post-modal-btn"),
  statusBar: document.getElementById("status-bar"),
  countdownSection: document.getElementById("countdown-section"),
  countdownGrid: document.getElementById("countdown-grid"),
  lockedSection: document.getElementById("locked-section"),
  unlockCardBtn: document.getElementById("unlock-card-btn"),
  pinnedSection: document.getElementById("pinned-section"),
  pinnedList: document.getElementById("pinned-list"),
  regularSection: document.getElementById("regular-section"),
  regularList: document.getElementById("regular-list"),
  emptyState: document.getElementById("empty-state"),
  errorState: document.getElementById("error-state"),
  errorDetail: document.getElementById("error-detail"),
  resetFiltersBtn: document.getElementById("reset-filters-btn"),
  modalBackdrop: document.getElementById("modal-backdrop"),
  modalClose: document.getElementById("modal-close"),
  modalCategory: document.getElementById("modal-category"),
  modalPinned: document.getElementById("modal-pinned"),
  modalPrivate: document.getElementById("modal-private"),
  modalTitle: document.getElementById("modal-title"),
  modalDate: document.getElementById("modal-date"),
  modalAuthor: document.getElementById("modal-author"),
  modalBody: document.getElementById("modal-body"),
  modalTags: document.getElementById("modal-tags"),
  authModal: document.getElementById("auth-modal"),
  authModalClose: document.getElementById("auth-modal-close"),
  authError: document.getElementById("auth-error"),
  googleLoginBtn: document.getElementById("google-login-btn"),
  emailLoginForm: document.getElementById("email-login-form"),
  registerBtn: document.getElementById("register-btn"),
  postModal: document.getElementById("post-modal"),
  postModalClose: document.getElementById("post-modal-close"),
  postForm: document.getElementById("post-form"),
};

// --- 主題管理 ---
function initTheme() {
  const saved = localStorage.getItem("board-theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("board-theme", next);
}

// --- 字體大小管理（小 / 中 / 大） ---
function applyFontSize(size) {
  const valid = ["sm", "md", "lg"].includes(size) ? size : "md";
  document.documentElement.setAttribute("data-font-size", valid);
  localStorage.setItem("board-font-size", valid);
  document.querySelectorAll(".font-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fontSize === valid);
  });
}

function initFontSize() {
  const saved = localStorage.getItem("board-font-size") || "md";
  applyFontSize(saved);
  document.querySelectorAll(".font-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyFontSize(btn.dataset.fontSize));
  });
}

// --- 安全轉義與簡易 Markdown / 自動連結渲染 ---
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInlineMarkdown(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  // 自動將純網址轉成可點擊連結（避免重複包覆 href="..."）
  html = html.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  return html;
}

function renderContentBlocks(lines) {
  const items = Array.isArray(lines) ? lines : String(lines || "").split(/\n+/);
  let html = "";
  let inList = false;

  for (const rawLine of items) {
    const line = String(rawLine).trim();
    if (!line) continue;

    if (line.startsWith("- ")) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${formatInlineMarkdown(line.slice(2))}</li>`;
      continue;
    }

    if (inList) {
      html += "</ul>";
      inList = false;
    }

    if (line.startsWith("### ")) {
      html += `<h3>${formatInlineMarkdown(line.slice(4))}</h3>`;
    } else {
      html += `<p>${formatInlineMarkdown(line)}</p>`;
    }
  }

  if (inList) html += "</ul>";
  return html;
}

function getAllAnnouncements() {
  if (state.currentUser) {
    return [...state.privateAnnouncements, ...state.publicAnnouncements];
  }
  return [...state.passcodeAnnouncements, ...state.publicAnnouncements];
}

// --- 渲染分類與卡片 ---
function renderCategories() {
  const all = getAllAnnouncements();
  const categories = ["全部", ...new Set(all.map((a) => a.category).filter(Boolean))];
  if (!categories.includes(state.selectedCategory)) {
    state.selectedCategory = "全部";
  }

  els.categoryFilters.innerHTML = "";
  for (const cat of categories) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `filter-pill${state.selectedCategory === cat ? " active" : ""}`;
    btn.textContent = cat;
    btn.addEventListener("click", () => {
      state.selectedCategory = cat;
      renderCategories();
      renderBoard();
    });
    els.categoryFilters.appendChild(btn);
  }
}

function createCard(item) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `card${item.pinned ? " is-pinned" : ""}`;
  btn.addEventListener("click", () => openModal(item));

  const tagsHtml = (item.tags || [])
    .map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`)
    .join("");

  btn.innerHTML = `
    <div class="card-top">
      <div class="card-badges">
        <span class="badge">${escapeHtml(item.category || "公告")}</span>
        ${item.pinned ? '<span class="badge badge-pin">置頂</span>' : ""}
        ${item.isPrivate ? '<span class="badge badge-lock">🔒 專屬</span>' : ""}
      </div>
      <span class="card-date">${escapeHtml(item.date || "")}</span>
    </div>
    <h3 class="card-title">${escapeHtml(item.title)}</h3>
    <p class="card-summary">${escapeHtml(item.summary || "")}</p>
    <div class="card-footer">
      <div class="card-tags">${tagsHtml}</div>
      <span class="read-more">閱讀全文 →</span>
    </div>
  `;
  return btn;
}

function isGameAnnouncement(item) {
  if (!item) return false;
  if (item.category === "作品分享" || item.category === "遊戲") return true;
  if (Array.isArray(item.tags) && item.tags.some((t) => /遊戲|新接龍/.test(t))) return true;
  return /遊戲|新接龍/.test(item.title || "");
}

function getPublishTimeMs(item) {
  if (typeof item.createdAtMs === "number") return item.createdAtMs;
  const parsed = Date.parse(item.publishedAt || item.date || "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getFilteredAnnouncements() {
  const q = state.searchQuery.trim().toLowerCase();
  return getAllAnnouncements()
    .filter((item) => {
      if (state.selectedCategory !== "全部" && item.category !== state.selectedCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.title,
        item.summary,
        item.category,
        item.author,
        ...(item.tags || []),
        ...(Array.isArray(item.content) ? item.content : [item.content]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      // 1. 專屬加密公告排在公開公告之後
      const privDiff = Number(Boolean(a.isPrivate)) - Number(Boolean(b.isPrivate));
      if (privDiff !== 0) return privDiff;
      // 2. 優先將遊戲排前面
      const gameDiff = Number(isGameAnnouncement(b)) - Number(isGameAnnouncement(a));
      if (gameDiff !== 0) return gameDiff;
      // 3. 依照發布時間，越晚發布排越前面
      const timeDiff = getPublishTimeMs(b) - getPublishTimeMs(a);
      if (timeDiff !== 0) return timeDiff;
      return (b.date || "").localeCompare(a.date || "");
    });
}

function renderBoard() {
  const all = getAllAnnouncements();
  const filtered = getFilteredAnnouncements();
  const pinned = filtered.filter((item) => item.pinned);
  const regular = filtered.filter((item) => !item.pinned);

  els.pinnedList.innerHTML = "";
  els.regularList.innerHTML = "";

  pinned.forEach((item) => els.pinnedList.appendChild(createCard(item)));
  regular.forEach((item) => els.regularList.appendChild(createCard(item)));

  els.pinnedSection.classList.toggle("hidden", pinned.length === 0);
  els.regularSection.classList.toggle("hidden", regular.length === 0);
  els.emptyState.classList.toggle("hidden", filtered.length > 0);
  const isUnlocked = Boolean(state.currentUser || state.passcodeUnlocked);
  els.lockedSection.classList.toggle("hidden", isUnlocked);

  const mainEl = document.querySelector(".main-content");
  if (mainEl) {
    const isFiltering = state.selectedCategory !== "全部" || state.searchQuery.trim() !== "";
    mainEl.classList.toggle("is-filtering", isFiltering);
  }

  els.statusBar.textContent = `目前顯示 ${filtered.length} 則公告（共 ${all.length} 則${isUnlocked ? "，含專屬公告" : ""}）`;
}

// --- 詳情彈窗 ---
function openModal(item) {
  els.modalCategory.textContent = item.category || "公告";
  els.modalPinned.classList.toggle("hidden", !item.pinned);
  els.modalPrivate.classList.toggle("hidden", !item.isPrivate);
  els.modalTitle.textContent = item.title;
  els.modalDate.textContent = item.date || "";
  els.modalAuthor.textContent = item.author ? `發布者：${item.author}` : "";
  els.modalBody.innerHTML = renderContentBlocks(item.content || item.summary);

  els.modalTags.innerHTML = (item.tags || [])
    .map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`)
    .join("");

  if (item.isPrivate && state.isAdmin && item.firestoreId) {
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-secondary";
    delBtn.style.marginLeft = "auto";
    delBtn.style.color = "#dc2626";
    delBtn.textContent = "刪除這則專屬公告";
    delBtn.addEventListener("click", async () => {
      if (confirm(`確定要刪除「${item.title}」嗎？`)) {
        await deleteDoc(doc(db, "announcements", item.firestoreId));
        closeModal();
      }
    });
    els.modalTags.appendChild(delBtn);
  }

  els.modalBackdrop.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  if (item.id && !item.isPrivate) {
    history.replaceState(null, "", `#${encodeURIComponent(item.id)}`);
  }
}

function closeModal() {
  els.modalBackdrop.classList.add("hidden");
  document.body.style.overflow = "";
  if (window.location.hash) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

// --- 載入公開公告 ---
async function loadPublicBoard() {
  try {
    const response = await fetch("announcements.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    if (data.boardTitle) {
      els.boardTitle.textContent = data.boardTitle;
      document.title = data.boardTitle;
    }
    if (data.boardSubtitle) {
      els.boardSubtitle.textContent = data.boardSubtitle;
    }
    if (data.lastUpdated) {
      els.lastUpdatedBadge.textContent = `最後更新：${data.lastUpdated}`;
    }

    state.publicAnnouncements = Array.isArray(data.announcements) ? data.announcements : [];
    state.countdowns = Array.isArray(data.countdowns) ? data.countdowns : [];
    startCountdowns();
    renderCategories();
    renderBoard();

    const hashId = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (hashId) {
      const target = state.publicAnnouncements.find((item) => item.id === hashId);
      if (target) openModal(target);
    }
  } catch (err) {
    els.pinnedSection.classList.add("hidden");
    els.regularSection.classList.add("hidden");
    els.statusBar.textContent = "";
    els.errorState.classList.remove("hidden");
    els.errorDetail.textContent = `載入 announcements.json 失敗（${err.message}）。`;
  }
}

// --- Firebase 登入與專屬公告 ---
const fbApp = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
const provider = new GoogleAuthProvider();
let unsubscribePrivate = null;

function openAuthModal() {
  els.authError.classList.add("hidden");
  els.authModal.classList.remove("hidden");
}

function closeAuthModal() {
  els.authModal.classList.add("hidden");
}

function showAuthError(msg) {
  els.authError.textContent = msg;
  els.authError.classList.remove("hidden");
}

els.authHeaderBtn.addEventListener("click", () => {
  if (state.currentUser) {
    signOut(auth);
  } else if (state.passcodeUnlocked) {
    state.passcodeUnlocked = false;
    state.passcodeAnnouncements = [];
    sessionStorage.removeItem("board-passcode-items");
    els.authHeaderBtn.textContent = "🔒 專屬登入";
    renderCategories();
    renderBoard();
  } else {
    openAuthModal();
  }
});

// --- 方式 1：AES-256-GCM 通關密語解密 ---
async function unlockWithPasscode(passcode) {
  const res = await fetch("locked-announcements.json", { cache: "no-store" });
  if (!res.ok) throw new Error("無法讀取加密公告檔");
  const { salt, iv, cipher } = await res.json();
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  const km = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passcode),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: fromB64(salt), iterations: 120000, hash: "SHA-256" },
    km,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, key, fromB64(cipher));
  return JSON.parse(new TextDecoder().decode(pt));
}

const togglePasscodeVis = document.getElementById("toggle-passcode-vis");
const passcodeInputEl = document.getElementById("passcode-input");
if (togglePasscodeVis && passcodeInputEl) {
  togglePasscodeVis.addEventListener("click", () => {
    const isHidden = passcodeInputEl.type === "password";
    passcodeInputEl.type = isHidden ? "text" : "password";
    togglePasscodeVis.textContent = isHidden ? "隱藏" : "顯示";
  });
}

document.getElementById("passcode-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  els.authError.classList.add("hidden");
  const input = document.getElementById("passcode-input");
  const passcode = input.value.trim();
  if (!passcode) return;

  try {
    const items = await unlockWithPasscode(passcode);
    state.passcodeUnlocked = true;
    state.passcodeAnnouncements = items;
    sessionStorage.setItem("board-passcode-items", JSON.stringify(items));
    if (!state.currentUser) {
      els.authHeaderBtn.textContent = "🔓 已用密語解鎖（鎖定）";
    }
    input.value = "";
    closeAuthModal();
    renderCategories();
    renderBoard();
  } catch (_) {
    showAuthError("通關密語錯誤，請再試一次。");
  }
});

// 還原同一瀏覽分頁已解鎖的密語內容
try {
  const cachedUnlocked = sessionStorage.getItem("board-passcode-items");
  if (cachedUnlocked) {
    state.passcodeUnlocked = true;
    state.passcodeAnnouncements = JSON.parse(cachedUnlocked);
    if (!state.currentUser) {
      els.authHeaderBtn.textContent = "🔓 已用密語解鎖（鎖定）";
    }
  }
} catch (_) {}

els.unlockCardBtn.addEventListener("click", openAuthModal);
els.authModalClose.addEventListener("click", closeAuthModal);
els.authModal.addEventListener("click", (e) => {
  if (e.target === els.authModal) closeAuthModal();
});

els.googleLoginBtn.addEventListener("click", async () => {
  els.authError.classList.add("hidden");
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    showAuthError("Google 登入失敗：" + err.message);
  }
});

els.emailLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.authError.classList.add("hidden");
  const email = document.getElementById("login-email").value.trim();
  const pass = document.getElementById("login-password").value;
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (_) {
    showAuthError("登入失敗：請檢查 Email 與密碼是否正確。");
  }
});

els.registerBtn.addEventListener("click", async () => {
  els.authError.classList.add("hidden");
  const email = document.getElementById("login-email").value.trim();
  const pass = document.getElementById("login-password").value;
  if (!email || pass.length < 6) {
    showAuthError("請輸入有效的 Email 與至少 6 碼密碼。");
    return;
  }
  try {
    await createUserWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    showAuthError("註冊失敗：" + err.message);
  }
});

// 管理員發文彈窗
els.openPostModalBtn.addEventListener("click", () => els.postModal.classList.remove("hidden"));
els.postModalClose.addEventListener("click", () => els.postModal.classList.add("hidden"));
els.postModal.addEventListener("click", (e) => {
  if (e.target === els.postModal) els.postModal.classList.add("hidden");
});

els.postForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.currentUser || !state.isAdmin) return;
  await addDoc(collection(db, "announcements"), {
    title: document.getElementById("post-title").value.trim(),
    category: document.getElementById("post-category").value,
    pinned: document.getElementById("post-pinned").checked,
    body: document.getElementById("post-body").value.trim(),
    author: state.currentUser.displayName || "丁丁老師",
    createdAt: serverTimestamp(),
  });
  e.target.reset();
  els.postModal.classList.add("hidden");
});

onAuthStateChanged(auth, (user) => {
  if (unsubscribePrivate) {
    unsubscribePrivate();
    unsubscribePrivate = null;
  }

  if (!user) {
    state.currentUser = null;
    state.isAdmin = false;
    state.privateAnnouncements = [];
    els.authHeaderBtn.textContent = "🔒 專屬登入";
    els.adminToolbar.classList.add("hidden");
    renderCategories();
    renderBoard();
    return;
  }

  if (!isAllowedUser(user.email)) {
    openAuthModal();
    showAuthError(`帳號 ${user.email} 不在授權名單內，請改用 @ms.mingdao.edu.tw 帳號登入。`);
    signOut(auth);
    return;
  }

  closeAuthModal();
  state.currentUser = user;
  state.isAdmin = ADMIN_EMAILS.includes((user.email || "").toLowerCase());
  els.authHeaderBtn.textContent = `🔓 ${user.displayName || user.email.split("@")[0]}（登出）`;
  els.adminToolbar.classList.toggle("hidden", !state.isAdmin);

  const q = query(collection(db, "announcements"), orderBy("createdAt", "desc"));
  unsubscribePrivate = onSnapshot(q, (snap) => {
    state.privateAnnouncements = snap.docs.map((d) => {
      const data = d.data();
      const dateStr = data.createdAt?.toDate
        ? data.createdAt.toDate().toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      const createdAtMs = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
      return {
        id: `priv-${d.id}`,
        firestoreId: d.id,
        isPrivate: true,
        createdAtMs,
        title: data.title || "專屬公告",
        category: data.category || "重要通知",
        pinned: Boolean(data.pinned),
        date: dateStr,
        author: data.author || "丁丁老師",
        tags: ["專屬內容"],
        summary: data.body || "",
        content: data.body || "",
      };
    });
    renderCategories();
    renderBoard();
  });
});

// --- 主視覺與基礎事件 ---
if (els.menuToggleBtn && els.headerDrawer) {
  els.menuToggleBtn.addEventListener("click", () => {
    const isHidden = els.headerDrawer.classList.toggle("hidden");
    els.menuToggleBtn.setAttribute("aria-expanded", String(!isHidden));
  });
}

els.themeToggle.addEventListener("click", toggleTheme);
els.searchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderBoard();
});
els.resetFiltersBtn.addEventListener("click", () => {
  state.selectedCategory = "全部";
  state.searchQuery = "";
  els.searchInput.value = "";
  renderCategories();
  renderBoard();
});
els.modalClose.addEventListener("click", closeModal);
els.modalBackdrop.addEventListener("click", (e) => {
  if (e.target === els.modalBackdrop) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!els.modalBackdrop.classList.contains("hidden")) closeModal();
    if (!els.authModal.classList.contains("hidden")) closeAuthModal();
    if (!els.postModal.classList.contains("hidden")) els.postModal.classList.add("hidden");
  }
});

// --- 公開活動日曆倒數（無秒數、四個日子整合於單一日曆內、到期自動撕除） ---
let countdownIntervalId = null;

function getActiveCountdowns() {
  const now = Date.now();
  return state.countdowns
    .map((item) => ({ ...item, _ts: Date.parse(item.target) }))
    .filter((item) => !Number.isNaN(item._ts) && item._ts > now)
    .sort((a, b) => a._ts - b._ts);
}

function calcTimeParts(targetTs, now) {
  const diff = Math.max(0, targetTs - now);
  const totalMin = Math.floor(diff / 60000);
  return {
    days: Math.floor(totalMin / 1440),
    hours: String(Math.floor((totalMin % 1440) / 60)).padStart(2, "0"),
    mins: String(totalMin % 60).padStart(2, "0"),
  };
}

function renderCountdowns() {
  if (!els.countdownSection || !els.countdownGrid) return;
  const now = Date.now();
  const active = getActiveCountdowns();

  if (active.length === 0) {
    els.countdownSection.classList.add("hidden");
    els.countdownGrid.innerHTML = "";
    if (countdownIntervalId) {
      clearInterval(countdownIntervalId);
      countdownIntervalId = null;
    }
    return;
  }

  const top = active[0];
  const topParts = calcTimeParts(top._ts, now);
  const rest = active.slice(1);

  els.countdownSection.classList.remove("hidden");
  els.countdownGrid.innerHTML = `
    <div class="calendar-stack">
      <div class="calendar-sheet">
        <div class="calendar-header">
          <div class="calendar-rings">
            <span class="cal-ring" aria-hidden="true"></span>
            <span class="cal-header-date">${escapeHtml(top.dateLabel || "")}</span>
          </div>
          <span class="cal-ring" aria-hidden="true"></span>
        </div>
        <div class="calendar-tear-line" aria-hidden="true"></div>
        <div class="calendar-body">
          <div class="calendar-main-row${rest.length === 0 ? " no-right" : ""}">
            <div class="calendar-left">
              <div class="calendar-event-info">
                <div class="calendar-emoji" aria-hidden="true">${escapeHtml(top.icon || "📅")}</div>
                <div>
                  <h3 class="calendar-event-title">${escapeHtml(top.title)}</h3>
                </div>
              </div>
              <div class="flip-digits" aria-label="剩餘時間">
                <div class="flip-unit">
                  <div class="flip-box">${topParts.days}</div>
                  <span class="flip-label">天</span>
                </div>
                <div class="flip-unit">
                  <div class="flip-box">${topParts.hours}</div>
                  <span class="flip-label">時</span>
                </div>
                <div class="flip-unit">
                  <div class="flip-box">${topParts.mins}</div>
                  <span class="flip-label">分</span>
                </div>
              </div>
            </div>
            ${
              rest.length > 0
                ? `<div class="calendar-right">
                    <div class="calendar-sub-list">
                      ${rest
                        .map((item) => {
                          const p = calcTimeParts(item._ts, now);
                          return `
                            <div class="cal-sub-row">
                              <span class="cal-sub-left">${escapeHtml(item.icon || "📅")} ${escapeHtml(item.title)} <span class="cal-sub-date">${escapeHtml(item.dateLabel || "")}</span></span>
                              <span class="cal-sub-time">${p.days}天 ${p.hours}時 ${p.mins}分</span>
                            </div>
                          `;
                        })
                        .join("")}
                    </div>
                  </div>`
                : ""
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

function startCountdowns() {
  if (countdownIntervalId) clearInterval(countdownIntervalId);
  renderCountdowns();
  if (state.countdowns.length > 0) {
    countdownIntervalId = setInterval(renderCountdowns, 15000);
  }
}

initTheme();
initFontSize();
loadPublicBoard();
