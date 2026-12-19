# 會員登入版公告欄（Firebase Authentication + Firestore）啟用指南

本專案已預先建好「**需要登入才能看**」的公告欄範本：
- `private-board.html`：單一 HTML 完整版（支援 Google 一鍵登入、Email/密碼登入、管理員發文／刪文）
- `firestore.rules`：資料庫安全規則（未登入者無法讀取任何公告；僅管理員可發文）

未來當你真正需要啟用時，只要依以下 **4 個步驟** 即可上線：

---

## 步驟 1：建立免費 Firebase 專案
1. 前往 [Firebase Console](https://console.firebase.google.com/)，登入 Google 帳號並點擊 **新增專案**。
2. 專案建立後，在首頁點擊 **`</>`（網頁應用程式）** 註冊一個 Web App，複製畫面上的 `firebaseConfig` 物件。

## 步驟 2：開啟登入功能（Authentication）
1. 左側選單點擊 **建構 → Authentication → 開始使用**。
2. 在 **Sign-in method** 中啟用：
   - **Google**（一鍵登入）
   - **電子郵件／密碼**（可選）

## 步驟 3：建立資料庫並套用安全規則（Firestore）
1. 左側選單點擊 **建構 → Firestore Database → 建立資料庫**（區域可選 `asia-east1` 台灣）。
2. 建立後切換到上方的 **規則（Rules）** 分頁。
3. 把本資料夾中的 `firestore.rules` 內容貼上去，將 `"your-admin-email@gmail.com"` 改成你自己的管理員 Email，然後點擊 **發布**。

## 步驟 4：填入設定並上傳到 GitHub Pages
1. 打開 `private-board.html`，找到最下方的 `FIREBASE_CONFIG` 與 `ADMIN_EMAILS`，分別填入步驟 1 複製的設定與你的管理員 Email。
2. 上傳到 GitHub 後，登入版公告欄網址就會是：
   `https://dinghorngyih-tech.github.io/private-board.html`
   （若想直接取代首頁，只要將它改名為 `index.html` 即可。）
