# 專案靜態公告板（GitHub Pages 版）

這是一個專為 **GitHub Pages** 設計的靜態公告板網頁，無需後端伺服器或額外打包工具，上傳到 GitHub 後即可免費上線。

## 專案檔案說明

- `index.html`：公告板主頁面結構
- `styles.css`：現代化響應式樣式（支援深色 / 淺色模式）
- `app.js`：搜尋、分類篩選、置頂排序與詳情彈窗邏輯
- `announcements.json`：**公告資料檔**（日後只需編輯此檔案即可新增或修改公告）
- `.github/workflows/pages.yml`：GitHub Pages 自動部署設定

---

## 從零開始部署到 GitHub Pages（給沒有 GitHub 帳號的新手）

### 步驟 1：免費註冊 GitHub 帳號
1. 前往 [GitHub 官網](https://github.com) 點擊 **Sign up**。
2. 輸入 Email、設定密碼與使用者名稱（Username，這個名稱也會出現在你未來的網址中，例如 `https://你的名稱.github.io/...`）。
3. 完成信箱驗證即可免費建立帳號。

### 步驟 2：建立新的 Repository（儲存庫）
1. 登入後點擊右上角 `+` → **New repository**。
2. **Repository name** 可填寫例如 `announcement-board`。
3. 權限選擇 **Public**（公開儲存庫可免費使用 GitHub Pages）。
4. 點擊 **Create repository**。

### 步驟 3：上傳本專案的所有檔案
1. 在剛建立好的 Repo 頁面，點擊 **uploading an existing file**。
2. 將本資料夾內的所有檔案（包含 `.github` 資料夾）拖曳到瀏覽器視窗中上傳。
   > 注意：如果電腦預設隱藏 `.github` 資料夾，可以在 Finder 按 `Command + Shift + .`（Mac）顯示隱藏檔，或在 Repo 頁面手動建立 `.github/workflows/pages.yml`。
3. 在下方 Commit changes 點擊 **Commit changes** 完成上傳。

### 步驟 4：啟用 GitHub Pages
1. 進入 Repo 上方的 **Settings**（設定）→ 左側選單的 **Pages**。
2. 在 **Build and deployment** 的 **Source** 下拉選單選擇 **GitHub Actions**。
3. 幾十秒後重新整理頁面，上方就會出現你的專屬公告板網址（格式為 `https://<你的帳號>.github.io/announcement-board/`）！

---

## 日後如何新增或修改公告？

不需要懂程式！直接在 GitHub 網頁版開啟 `announcements.json`，點擊右上角的鉛筆圖示（Edit this file），依照現有格式新增一筆物件並儲存（Commit changes），約 1 分鐘後網頁就會自動更新。

### 單筆公告格式範例

```json
{
  "id": "ann-005",
  "title": "你的公告標題",
  "category": "重要通知",
  "pinned": false,
  "date": "2026-12-20",
  "author": "發布者名稱",
  "tags": ["標籤1", "標籤2"],
  "summary": "顯示在卡片上的簡短摘要。",
  "content": [
    "第一段詳細說明文字。",
    "### 小標題",
    "- 條列項目一，支援 **粗體** 與 `程式碼`",
    "- 條列項目二，支援 [超連結](https://example.com)"
  ]
}
```

## 本機預覽方式

在專案資料夾內執行以下指令即可於瀏覽器預覽：

```bash
python3 -m http.server 8080
```

接著用瀏覽器打開 `http://localhost:8080` 即可查看效果。
