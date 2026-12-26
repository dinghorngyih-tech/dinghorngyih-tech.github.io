# 公告板小遊戲開發與部署規範（RULES.md）

本專案（`announcement-board`）未來新增或改版任何網頁小遊戲時，請一律遵循以下規範。日後開新對話只需說：「請依照 `RULES.md` 設計一款［新遊戲］」。

---

## 一、預設架構與技術方向（免建置純靜態 ESM）

1. **存放位置與公告板整合**
   - 遊戲獨立放在 `games/<game-slug>/` 目錄下。
   - 頁首提供 `← 公告板` 返回連結（`href="../../"`）。
   - 於 `announcements.json` 新增對應公告（更新 `lastUpdated` 與置頂/分類資訊）。
   - 於 `firebase.json` 新增該遊戲路徑（`/games/<game-slug>/**`）的專屬嚴格 CSP 與安全標頭，避免影響既有遊戲。

2. **檔案拆分與模組化**
   - `index.html`：純結構、嚴格 CSP `<meta>` 與資源引入（使用 `<script type="module" src="./src/app.js"></script>`）。
   - `style.css`：樣式與響應式 RWD 排版，支援手機與桌面操作。
   - `src/app.js`：遊戲核心邏輯與畫面互動。
   - `src/storage.js`：獨立存檔管理層（封裝讀寫與驗證邏輯，預留未來從本機切換至 Firebase Firestore）。
   - `src/worker.js`（選用）：AI 搜尋、題目產生或複雜運算獨立放入 Web Worker，避免卡死主執行緒。

3. **第三方套件**
   - 優先零外部依賴或下載至本地 `vendor/`。
   - 若必須使用外部 CDN，`<script>` 與 `<link>` 必須加上 SRI（`integrity="sha384-..."`）與 `crossorigin="anonymous"`。

---

## 二、存檔格式與 Local-First 策略（V1）

- V1 階段先使用 `localStorage` 實作本機存檔，免登入即玩。
- `src/storage.js` 統一使用以下 JSON 結構，預留未來串接 Firebase Auth / Firestore（`users/{uid}/saves/slot1`）：
  - `schemaVersion`: 整數（目前為 `1`，供未來改版遷移）
  - `revision`: 整數（每次存檔遞增，供未來衝突比對）
  - `updatedAt`: ISO 8601 時間字串
  - `data`: 遊戲實際狀態（進度、分數、設定等）
- **寫入策略**：畫面即時更新，寫入存檔加上防抖（Debounce），並於 `beforeunload` / `visibilitychange` 時立即沖刷（Flush）。

---

## 三、資安規範（必須遵守）

1. **內容安全政策（CSP）**
   - 在 `index.html` 的 `<head>` 加入嚴格 CSP `<meta>`（如 `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`）。
   - `frame-ancestors 'self'`（或 `'none'`）改寫在 `firebase.json` 的 HTTP 標頭中，避免 `<meta>` 產生瀏覽器警告。
   - 禁止行內腳本（inline script）、行內事件（`onclick=` 等）與 `eval()` / `new Function`。

2. **防範 DOM 型 XSS**
   - 禁止使用 `innerHTML`、`outerHTML`、`insertAdjacentHTML` 或 `document.write` 拼接動態資料或玩家輸入。
   - 所有動態 DOM 建立與文字渲染一律使用 `document.createElement`、`textContent` 與 `setAttribute`。

3. **輸入與存檔驗證**
   - 讀取 `localStorage`、URL 參數或匯入的 JSON 存檔時，必須進行 `try/catch` 解析、檔案大小上限、原型污染鍵名阻擋（`__proto__`、`constructor`、`prototype`）、型別與數值範圍驗證。
   - 資料損毀時應安全重置並提示使用者，不可白畫面或拋出未捕捉例外。

4. **機密與組態保護**
   - 程式碼與 Git 儲存庫不可寫死任何私鑰、API Token 或敏感資訊，並維持標準 `.gitignore`。

---

## 四、標準工作流程：本機預覽與部署後稽核

### 1. 本機預覽測試（免提醒、主動提供連結）
- 遊戲設計完成後，若需要使用者進行本機預覽測試，**直接確認／啟動本機靜態伺服器**（例如 `python3 -m http.server 8000`），並**直接附上可點擊的測試連結**（例如 `http://localhost:8000/games/<game-slug>/`），讓使用者點選即可立即測試，不必再手動輸入指令。

### 2. 上傳／部署後主動資安檢查與回報（免提醒）
- 每次完成遊戲上傳／部署（Firebase Hosting 或 GitHub Pages）後，**主動執行資安檢查並回報結果與建議**，項目包含：
  - 靜態掃描：確認無不安全的 `innerHTML`、`eval`、行內腳本或未加 SRI 的外部 CDN。
  - HTTP 安全標頭與 CSP：確認線上的 `Content-Security-Policy`、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy` 與 `Permissions-Policy` 是否正確生效。
  - 敏感資訊與公開檔案：確認未誤傳 `.env`、金鑰、`serviceAccountKey` 或多餘的內部設定檔。
  - 雲端規則（若有用到 Firebase）：確認 `firestore.rules` 權限邊界、欄位白名單與大小限制無漏洞。

---

## 五、交付自我檢查清單

每次交付新遊戲時，於 Artifacts 產生「資安與架構自我檢查清單」，逐項回報：
- 是否完全移除不安全的 `innerHTML` / `outerHTML` / `document.write` / `eval`
- 所有外部資源是否已本地化或加上 SRI
- CSP 是否正確設定且瀏覽器 Console 無違反警告
- `src/storage.js` 是否已隔離並具備 `schemaVersion`、`revision`、`updatedAt` 與容錯驗證
- 是否已提供可直接點擊的本機預覽連結
- （部署後）是否已完成線上資安檢查與改善建議回報

---

## 六、V2 雲端資安附則（升級跨裝置登入存檔時適用）

當特定遊戲確定要從 Local-First 升級接入 Firebase Auth / Firestore 時，額外補齊：
1. **`firestore.rules`**：強制 `request.auth != null && request.auth.uid == userId`，並嚴格限制允許寫入的欄位與資料大小上限。
2. **`.github/workflows/deploy.yml`**：使用 GitHub Secrets 進行 Firebase Hosting 自動化部署，確保金鑰不外洩。
3. **`src/storage.js` 雲端同步層**：實作「延遲數秒同步」與「本機／雲端 `revision` 衝突時彈窗讓玩家選擇」。
