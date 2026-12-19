(() => {
  const state = {
    announcements: [],
    selectedCategory: "全部",
    searchQuery: "",
  };

  const els = {
    boardTitle: document.getElementById("board-title"),
    boardSubtitle: document.getElementById("board-subtitle"),
    lastUpdatedBadge: document.getElementById("last-updated-badge"),
    themeToggle: document.getElementById("theme-toggle"),
    searchInput: document.getElementById("search-input"),
    categoryFilters: document.getElementById("category-filters"),
    statusBar: document.getElementById("status-bar"),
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
    modalTitle: document.getElementById("modal-title"),
    modalDate: document.getElementById("modal-date"),
    modalAuthor: document.getElementById("modal-author"),
    modalBody: document.getElementById("modal-body"),
    modalTags: document.getElementById("modal-tags"),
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

  // --- 安全轉義與簡易 Markdown 渲染 ---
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
    return html;
  }

  function renderContentBlocks(lines) {
    const items = Array.isArray(lines) ? lines : [String(lines || "")];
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

    if (inList) {
      html += "</ul>";
    }
    return html;
  }

  // --- 渲染分類與卡片 ---
  function renderCategories() {
    const categories = ["全部", ...new Set(state.announcements.map((a) => a.category).filter(Boolean))];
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

  function getFilteredAnnouncements() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.announcements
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
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }

  function renderBoard() {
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

    els.statusBar.textContent = `目前顯示 ${filtered.length} 則公告（共 ${state.announcements.length} 則）`;
  }

  // --- 詳情彈窗 ---
  function openModal(item) {
    els.modalCategory.textContent = item.category || "公告";
    els.modalPinned.classList.toggle("hidden", !item.pinned);
    els.modalTitle.textContent = item.title;
    els.modalDate.textContent = item.date || "";
    els.modalAuthor.textContent = item.author ? `發布者：${item.author}` : "";
    els.modalBody.innerHTML = renderContentBlocks(item.content || item.summary);
    els.modalTags.innerHTML = (item.tags || [])
      .map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`)
      .join("");

    els.modalBackdrop.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    if (item.id) {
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

  // --- 初始化與載入資料 ---
  async function loadBoard() {
    try {
      const response = await fetch("announcements.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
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

      state.announcements = Array.isArray(data.announcements) ? data.announcements : [];
      renderCategories();
      renderBoard();

      const hashId = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      if (hashId) {
        const target = state.announcements.find((item) => item.id === hashId);
        if (target) openModal(target);
      }
    } catch (err) {
      els.pinnedSection.classList.add("hidden");
      els.regularSection.classList.add("hidden");
      els.statusBar.textContent = "";
      els.errorState.classList.remove("hidden");
      els.errorDetail.textContent = `載入 announcements.json 失敗（${err.message}）。請透過本機伺服器或 GitHub Pages 開啟網頁。`;
    }
  }

  function bindEvents() {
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
      if (e.key === "Escape" && !els.modalBackdrop.classList.contains("hidden")) {
        closeModal();
      }
    });
  }

  initTheme();
  bindEvents();
  loadBoard();
})();
