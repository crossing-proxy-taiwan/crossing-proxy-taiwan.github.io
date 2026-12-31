# 生活知識庫怎麼加文章

這個資料夾的 HTML 由 `npm run build` 產生。GitHub Pages 直接提供已提交的檔案，不需要另開 CI。

## 網址

既有網站用 `/zh/`、`/vi/` 這種語言代碼，知識庫沿用同一套，不改成 `/zh-tw/`。

- 知識庫語言選擇：`/guide/`
- 各語言知識庫：`/guide/zh/`、`/guide/vi/` 等
- 文章語言選擇：`/guide/<slug>/`
- 文章正文：`/guide/<slug>/zh/`、`/guide/<slug>/vi/`、`/guide/<slug>/th/`、`/guide/<slug>/en/`、`/guide/<slug>/id/`

`data/site-config.json` 的 `supported_languages` 寫 `zh-tw` 時，建置會對到既有的 `zh` 頁。不要改全站預設語言，首頁仍是 `/` 的語言選擇頁。

## 新增一篇已審核文章

1. 在 `data/articles.json` 為每個語言各寫一筆。必要欄位：`article_id`、`category`、`language`、`title`、`slug`、`description`、`keywords`、`published_at`、`updated_at`、`official_sources`、`related_products`、`related_services`、`related_articles`、`review_status`。
2. 模板還會讀 `audience`、`preparation`、`steps`、`faq`、`free_help`。步驟可含 `title`、`text`、`image`、`image_alt`、`caution`、`error`。
3. `category` 只能用這 12 個代碼：`gov-docs`、`ezway`、`driving`、`scooter`、`banking`、`tax`、`shipping`、`housing`、`mobile`、`daily-goods`、`regulations`、`daily-life`。
4. 已寫好、等待經營者審核的文章用 `review_status: "review"`。這會產生文章 HTML，但預設 `noindex`，不進 sitemap，首頁導覽也不出現。
5. 經營者審核通過後，只要把 `data/site-config.json` 的 `hub_review_enabled` 改成 `true`，再執行 `npm run build`。這一個開關會讓 review 文章進入知識庫列表、sitemap 與首頁導覽，並拿掉 noindex。若要改成正式發布，再把該文的 `review_status` 改成 `published`。
6. 未完成的文章保持 `awaiting-content`，不會產生公開 HTML。
6. 執行 `npm run build` 與 `npm run check`，提交產生的 HTML、`data/guide-index.json`、`sitemap.xml`。

官方來源只寫已打開核對過的名稱、網址與查閱日期。不要補沒查到的法規、價格或連結。

## 商品與服務

- `data/products.json`：只有 `status` 為 `active` 且 `affiliate_url` 不是空值，並且 `affiliate_enabled` 為 `true` 時，商品區塊才會出現。
- 每篇文章只在常見問題之後、到府服務之前放一個推薦商品區塊。連結使用 `rel="sponsored nofollow noopener"`，只在使用者點擊後開啟。頁面不顯示分潤或佣金說明。
- 泰文、英文、印尼文譯稿在 `data/articles.json` 以 `native_review: "待人工母語校稿"` 標註。建置後只寫進頁面 meta，不顯示給讀者。
- `data/services.json` 與 `ezway_service_enabled`：旗標為 `false` 時，只顯示 LINE 詢問，不顯示價格或縣市。
- 知識庫與文章的 LINE 按鈕使用經營者指定的 `https://lin.ee/Z81XgjRe`。首頁仍保留原本的 `https://lin.ee/SQbAREU`。lin.ee 不支援預填文字，所以頁面提供複製詢問文字，不使用 oaMessage。
- 社群貼文直接連到文章頁，例如 `/guide/ezway/zh/`。文章裡的讀卡機按鈕只在訪客點擊後打開 `https://s.shopee.tw/5LEcXtMqcL`，不改這個短網址，也不做自動跳轉。
- 上線開關：把 `hub_review_enabled` 改成 `true` 後執行 `npm run build`。這會拿掉知識庫與 review 文章的 noindex，把它們加入 sitemap 與首頁導覽。`guide/_preview/` 仍保持 noindex。這個開關目前維持 `false`。

## 本機預覽模板

```bash
npm run build
npm run build:preview
```

預覽頁寫在 `guide/_preview/`，已被 `.gitignore` 與 `robots.txt` 排除，不要提交。

## 統計

`ga4_measurement_id` 目前是空字串。沒有評估 ID 時，不會載入 GA4。知識庫頁會把同樣的點擊事件送到既有 GoatCounter 網站代碼 `crossingproxy`。事件只帶文章、語言、商品、位置與通過檢查的 utm，不送個人資料。
