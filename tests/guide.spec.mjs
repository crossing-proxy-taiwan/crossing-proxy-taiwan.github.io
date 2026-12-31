import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");

test.beforeAll(() => {
  const built = spawnSync(process.execPath, [join(root, "scripts/build-guide.mjs"), "--preview"], {
    cwd: root,
    encoding: "utf8",
  });
  if (built.status !== 0) throw new Error(built.stderr || built.stdout || "preview build failed");
});

test("homepage language pages still render and show the knowledge hub nav", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto("/zh/?country=TW");
  await expect(page.locator("h1")).toBeVisible();
  if (await page.locator(".fold-button").isVisible()) await page.locator(".fold-button").click();
  await expect(page.locator('[data-nav="guide"]')).toBeVisible();
  await expect(page.locator('[data-nav="guide"]')).toHaveAttribute("href", "/guide/zh/");
  if (await page.locator(".fold-button").isVisible()) await page.locator(".fold-button").click();
  await page.locator(".lang-toggle").click();
  await expect(page.locator("#lang-menu")).toBeVisible();
  await page.goto("/vi/?country=VN");
  await expect(page.locator("h1")).toBeVisible();
  expect(errors).toEqual([]);
});

test("public hub lists the published EZ WAY guide and hides prices", async ({ page }) => {
  await page.goto("/guide/zh/");
  await expect(page.locator("h1")).toHaveText("生活知識庫");
  await expect(page.locator("#guide-search")).toBeVisible();
  await expect(page.locator("[data-article-card]")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "EZ WAY 外籍人士實名認證圖文教學" }).first()).toBeVisible();
  await expect(page.getByText("前往蝦皮購買讀卡機")).toHaveCount(0);
  await expect(page.locator('a[href="https://lin.ee/Z81XgjRe"]').first()).toBeVisible();
  await expect(page.getByText("單人 NT$350，兩人以上每人 NT$300")).toBeVisible();
  await expect(page.getByText("加入 LINE 好友折 NT$50")).toBeVisible();
  await expect(page.getByText("台北市、新北市、新竹、台中")).toBeVisible();
  await expect(page.getByText("預約制")).toBeVisible();
  await expect(page.getByText("USDT")).toBeVisible();
  await expect(page.getByText("請勿透過社群媒體或客服聊天傳送居留證資料、健保卡密碼或驗證碼。")).toBeVisible();
  await expect(page.locator(".line-discount a[href='https://lin.ee/Z81XgjRe']")).toBeVisible();
  await expect(page.locator('a[href="tel:0923870421"]')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await page.locator("#guide-search").fill("EZ WAY");
  await expect(page.locator("#search-empty")).toBeHidden();
});

test("preview template renders required blocks and hides inactive products", async ({ page }) => {
  await page.goto("/guide/_preview/preview-template/zh/");
  await expect(page.locator("h1")).toHaveText("模板預覽（非正式文章）");
  await expect(page.locator("#toc")).toBeVisible();
  await expect(page.locator("#steps .step-card")).toHaveCount(1);
  await expect(page.locator("#faq details")).toHaveCount(1);
  await expect(page.locator("[data-product]")).toHaveCount(0);
  await expect(page.getByText("前往蝦皮購買讀卡機")).toHaveCount(0);
  await expect(page.getByText("預約到府協助實名認證")).toBeVisible();
  await expect(page.locator('a[data-service-booking]')).toHaveAttribute("href", "https://lin.ee/Z81XgjRe");
  await expect(page.getByText("單人 NT$350，兩人以上每人 NT$300")).toBeVisible();
  await expect(page.getByText("加入 LINE 好友折 NT$50")).toBeVisible();
  await expect(page.locator("#booking-message")).toHaveValue("您好，我想預約到府協助 EZ WAY 實名認證。");
  await page.locator("#faq summary").click();
  await expect(page.locator("#faq details")).toHaveAttribute("open", "");
});

test("preview hub search and category filter work", async ({ page }) => {
  await page.goto("/guide/_preview/zh/");
  await expect(page.locator("[data-article-card]")).toHaveCount(1);
  await page.locator("#guide-search").fill("不存在的詞");
  await expect(page.locator("[data-article-card]")).toBeHidden();
  await page.locator("#guide-search").fill("模板");
  await expect(page.locator("[data-article-card]")).toBeVisible();
  await page.locator('[data-category-filter="daily-life"]').click();
  await expect(page.locator("[data-article-card]")).toBeVisible();
});

test("published EZ WAY articles render verified content", async ({ page }) => {
  await page.goto("/guide/zh/");
  await expect(page.locator("[data-article-card]")).toHaveCount(1);
  await page.goto("/guide/ezway/zh/");
  await expect(page.locator("h1")).toContainText("EZ WAY");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator("#maintenance")).toHaveCount(0);
  await expect(page.getByText("一般型晶片讀卡機").first()).toBeVisible();
  await expect(page.getByText("請洽官方客服").first()).toBeVisible();
  await expect(page.locator("#step-01")).toBeVisible();
  await expect(page.getByText("簡訊驗證不等於認證完成").first()).toBeVisible();
  await expect(page.getByText("下一步需用健保卡註冊密碼，不是 EZ WAY 登入密碼")).toBeVisible();
  await expect(page.locator("#step-15")).toBeVisible();
  await expect(page.getByText("出倉處理").first()).toBeVisible();
  await expect(page.locator("#prepare .tip")).toContainText("一般型晶片讀卡機");
  await expect(page.locator("#step-04 + .tip")).toContainText("2099-12-31");
  await expect(page.locator("#step-08 + .tip")).toContainText("背面流水號");
  await expect(page.locator("#step-11 + .tip")).toContainText("通訊門號");
  await expect(page.locator("#step-11 + .tip")).toContainText("身分證字號");
  await expect(page.locator("#step-08 + .tip")).not.toContainText("2026-12-31");
  await expect(page.locator(".tip")).toHaveCount(4);
  await expect(page.getByText("單人 NT$350，兩人以上每人 NT$300")).toBeVisible();
  await expect(page.getByText("加入 LINE 好友折 NT$50")).toBeVisible();
  await expect(page.getByText("請勿透過社群媒體或客服聊天傳送居留證資料、健保卡密碼或驗證碼。")).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://crossing-proxy-taiwan.github.io/guide/ezway/zh/");
  await expect(page.locator('a[href="https://s.shopee.tw/5LEcXtMqcL"]')).toHaveCount(1);
  await expect(page.getByText("前往蝦皮購買讀卡機")).toBeVisible();
  await expect(page.getByText("這是蝦皮推廣連結。若透過此連結購買，本站可能獲得分潤。")).toBeVisible();
  await expect(page.locator('a[data-affiliate="ezway-card-reader-001"]')).toHaveAttribute("rel", "sponsored nofollow noopener");
  await expect(page.locator('a[data-affiliate="ezway-card-reader-001"]')).toHaveAttribute("target", "_blank");
  await page.locator("[data-zoom-src]").first().click();
  await expect(page.locator(".image-lightbox")).toBeVisible();
  await page.locator("[data-zoom-close]").click();
  await expect(page.locator(".image-lightbox")).toBeHidden();
  await expect(page.getByText("本網站部分商品連結為聯盟行銷連結")).toHaveCount(0);
  await page.goto("/guide/ezway/vi/");
  await expect(page.locator("h1")).toContainText("EZ WAY");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.getByText("vui lòng liên hệ tổng đài chính thức").first()).toBeVisible();
  await expect(page.locator('a[href="https://s.shopee.tw/5LEcXtMqcL"]')).toHaveCount(1);
  await expect(page.getByText("Mua đầu đọc thẻ trên Shopee")).toBeVisible();
  await expect(page.getByText("Một người NT$350, từ hai người trở lên mỗi người NT$300")).toBeVisible();
  await expect(page.getByText("Kết bạn LINE giảm NT$50")).toBeVisible();
  await expect(page.getByText("Cơ quan Bảo hiểm Y tế (健保署)").first()).toBeVisible();
  await expect(page.getByText("Cục Bảo hiểm Y tế")).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://crossing-proxy-taiwan.github.io/guide/ezway/vi/");
  await expect(page.locator('link[rel="alternate"][hreflang="zh-Hant"]')).toHaveAttribute("href", /\/guide\/ezway\/zh\/$/);
  await expect(page.locator('link[rel="alternate"][hreflang="th"]')).toHaveAttribute("href", /\/guide\/ezway\/th\/$/);
});

test("removed go page is gone and translated review articles stay noindex", async ({ page }) => {
  const missing = await page.goto("/go/card-reader/");
  expect(missing?.status()).toBe(404);
  for (const [path, help] of [
    ["/guide/ezway/en/", "please contact official customer service"],
    ["/guide/ezway/th/", "กรุณาสอบถามศูนย์บริการลูกค้าอย่างเป็นทางการ"],
    ["/guide/ezway/id/", "silakan hubungi layanan pelanggan resmi"],
  ]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
    await expect(page.locator('meta[name="cp-native-review"]')).toHaveAttribute("content", "待人工母語校稿");
    await expect(page.getByText("待人工母語校稿")).toHaveCount(0);
    await expect(page.locator("h1")).toContainText("EZ WAY");
    await expect(page.getByText(help).first()).toBeVisible();
    await expect(page.getByText("會員註冊").first()).toBeVisible();
    await expect(page.locator("#step-12")).toBeVisible();
    await expect(page.locator("#step-15")).toBeVisible();
    await expect(page.locator(".tip")).toHaveCount(4);
    await expect(page.locator("#step-04 + .tip")).toContainText("2099-12-31");
    await expect(page.locator("#step-11 + .tip")).toContainText("通訊門號");
    await expect(page.locator("#stage3 img").first()).toBeVisible();
    await expect(page.locator('a[href="https://s.shopee.tw/5LEcXtMqcL"]')).toHaveCount(1);
    await expect(page.locator('a[href="https://lin.ee/Z81XgjRe"]').first()).toBeVisible();
    await expect(page.getByText("NT$350").first()).toBeVisible();
    await expect(page.getByText("NT$300").first()).toBeVisible();
    await expect(page.locator(".line-discount a[href='https://lin.ee/Z81XgjRe']")).toBeVisible();
    await expect(page.getByText(/NT\$500|NT\$450|NT\$400/)).toHaveCount(0);
    await expect(page.locator("#sources a").first()).toBeVisible();
  }
});

test("guide language switch keeps the current step anchor", async ({ page }) => {
  await page.goto("/guide/ezway/zh/#step-08");
  await expect(page.locator("#step-08")).toBeVisible();
  if (await page.locator(".fold-button").isVisible()) await page.locator(".fold-button").click();
  await page.locator(".lang-toggle").click();
  await page.locator('#lang-menu a[hreflang="vi"]').click();
  await expect(page).toHaveURL(/\/guide\/ezway\/vi\/#step-08$/);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#step-08")).toBeInViewport();
  await expect(page.locator("h1")).toContainText("EZ WAY");
});

test("guide UTM stays off the canonical and click events stay free of personal data", async ({ page }) => {
  await page.route("**/data/analytics.json", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ provider: "goatcounter", site: "example" }),
    }),
  );
  await page.route("**/gc.zgo.at/count.js", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: `window.__gcCalls = window.__gcCalls || [];
window.__gcCalls.push({ pageview: true, search: location.search, href: location.href });
window.goatcounter = window.goatcounter || {};
window.goatcounter.count = function (vars) { window.__gcCalls.push(vars); };`,
    }),
  );
  await page.goto("/guide/ezway/zh/?utm_source=facebook&utm_medium=social&utm_campaign=ezway_v2&utm_content=a-15&passport=A123456789");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://crossing-proxy-taiwan.github.io/guide/ezway/zh/");
  await page.waitForFunction(() => window.goatcounter && typeof window.goatcounter.count === "function");
  await expect(page).toHaveURL(/utm_source=facebook/);
  expect(page.url()).not.toContain("passport");
  expect(page.url()).not.toContain("A123456789");
  const pageview = await page.evaluate(() => window.__gcCalls.find((call) => call && call.pageview));
  expect(pageview.search).toContain("utm_source=facebook");
  expect(pageview.search).toContain("utm_campaign=ezway_v2");
  expect(pageview.search).toContain("utm_content=a-15");
  expect(pageview.search).not.toContain("passport");
  await page.locator('a[data-affiliate="ezway-card-reader-001"]').evaluate((link) => {
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
  });
  await page.locator('a[data-affiliate="ezway-card-reader-001"]').click();
  if (await page.locator(".fold-button").isVisible()) await page.locator(".fold-button").click();
  await page.locator('a[data-line-click="header"]').evaluate((link) => {
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
  });
  await page.locator('a[data-line-click="header"]').click();
  const events = await page.evaluate(() => (window.__gcCalls || []).filter((call) => call && call.event));
  const paths = events.map((call) => call.path || "");
  expect(paths.some((path) => path.startsWith("affiliate_click:"))).toBe(true);
  expect(paths.some((path) => path.startsWith("line_click:"))).toBe(true);
  expect(paths.join(" ")).not.toMatch(/A123456789|0912|護照|居留證/);
});

test("homepage keeps the original LINE link", async ({ page }) => {
  await page.goto("/zh/?country=TW");
  await expect(page.locator('a[href="https://lin.ee/SQbAREU"]').first()).toBeVisible();
  await expect(page.locator('a[href="https://lin.ee/Z81XgjRe"]')).toHaveCount(0);
});

test("privacy page states non-government status and does not load GA4", async ({ page }) => {
  const ga = [];
  page.on("request", (request) => {
    if (/googletagmanager|google-analytics/.test(request.url())) ga.push(request.url());
  });
  await page.goto("/privacy/zh/");
  await expect(page.locator("h1")).toContainText("非官方聲明");
  await expect(page.getByText("不是政府機關網站")).toBeVisible();
  expect(ga).toEqual([]);
});

for (const width of [375, 390, 768, 1280]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/zh/?country=TW", "/guide/zh/", "/guide/ezway/zh/", "/guide/ezway/vi/", "/guide/ezway/en/", "/guide/ezway/th/", "/guide/ezway/id/", "/guide/_preview/preview-template/zh/"]) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      expect(overflow, path).toBeFalsy();
    }
  });
}
