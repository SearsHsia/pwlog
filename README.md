# 接案紀錄（陪玩接案工具）

用手機就能操作的單頁網頁工具，功能有：案件管理、排班行事曆、打卡＋雇主簽名、薪資統計。資料存在瀏覽器裡，也可以一鍵同步到 GitHub repo 裡的 JSON 檔。

## 部署（建議用兩個 repo）

| Repo | 公開/私人 | 放什麼 |
|---|---|---|
| `pwlog`（工具） | 公開 | `index.html`，開啟 GitHub Pages |
| `pwlog-data`（資料） | **私人** | 由工具自動寫入的 `data/records.json` |

工具 repo 裡沒有任何個人資料，所以可以公開，也就能使用免費版 GitHub Pages。所有紀錄、簽名都放在私人的資料 repo。

1. 建立公開 repo `pwlog`，上傳 `index.html` → Settings → Pages → Branch `main` / root → 取得網址 `https://<帳號>.github.io/pwlog/`
2. 建立私人 repo `pwlog-data`（勾選 Add README，讓 `main` 分支存在）
3. 建立 Token：GitHub → Settings → Developer settings → Fine-grained tokens
   - Repository access：Only select → `pwlog-data`
   - Permissions：Contents → **Read and write**
4. 用手機開啟 Pages 網址 →「設定」→ 填入帳號、`pwlog-data`、Token →「立即同步」
5. 想要像 App 一樣開啟：用 Safari/Chrome 的「加入主畫面」

## 開源注意事項
- 程式碼裡沒有任何寫死的帳號、repo 或路徑；每個使用者在「設定」頁填自己的資料 repo，所以開源時**不用改程式**。
- `.gitignore` 已排除 `data/`、`*.json`、`*.csv`，避免把備份或匯出檔誤推到公開的工具 repo。
- **不要把資料檔路徑設成工具 repo 本身**，否則紀錄和簽名會被公開。
- 授權：MIT（見 LICENSE）。

## 同步規則
- 按「立即同步」時，會先讀取遠端資料，再和本機資料合併，然後寫回 GitHub。每次同步都是一個 commit，可以從 commit 歷史查到過去的版本。
- 同一筆資料兩邊都改過時，以最後修改的那一邊為準；刪除會記錄成墓碑，所以不會被另一台裝置的同步復活。
- Token 只存在該裝置的瀏覽器（localStorage），不會寫進資料檔。

## 計算規則
- 時薪：計費分鐘 =（結束 − 開始 − 休息），再依案件的「計時單位」（1/15/30/60 分）和取整方式（四捨五入／捨去／進位）調整。
- 試用期：打卡**開始日期** ≤「試用期至」（含當天）時，使用試用時薪。
- 按件：件數 × 單價。
- 報表依案件的結算週期（天／週／月／年；週採 ISO 週，週一起算）分組。

## 測試
```bash
node tests/core.test.js index.html        # 19 項計算邏輯單元測試
python3 tests/e2e.py index.html shots     # 瀏覽器端對端測試（需 playwright）
```
