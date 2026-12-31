import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const catalog = JSON.parse(readFileSync(join(root, "data/catalog.json"), "utf8"));
const locales = Object.fromEntries(
  catalog.langs.map((lang) => [lang.id, JSON.parse(readFileSync(join(root, "data/locales", `${lang.id}.json`), "utf8"))]),
);
const errors = [];

function walk(value, path, out) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    Object.keys(value).sort().forEach((key) => walk(value[key], `${path}.${key}`, out));
    return;
  }
  out.push(path);
}

const baseKeys = [];
walk(locales.zh, "zh", baseKeys);
for (const lang of catalog.langs) {
  const keys = [];
  walk(locales[lang.id], lang.id, keys);
  if (keys.join("\n") !== baseKeys.join("\n").replaceAll("zh", lang.id)) {
    const expected = new Set(baseKeys.map((key) => key.replace(/^zh/, lang.id)));
    const actual = new Set(keys);
    const missing = [...expected].filter((key) => !actual.has(key));
    const extra = [...actual].filter((key) => !expected.has(key));
    if (missing.length || extra.length) {
      errors.push(`${lang.id} keys missing ${missing.slice(0, 12).join(", ")} extra ${extra.slice(0, 12).join(", ")}`);
    }
  }
  for (const service of catalog.services) {
    if (!locales[lang.id].services[service.id]) errors.push(`${lang.id} missing service ${service.id}`);
  }
  const drivingIds = (locales[lang.id].inquiry.profiles.driving?.fields || []).map((field) => field.id).join(",");
  if (drivingIds !== "nationality,city,licenseNeed,hasLicense,when,need") {
    errors.push(`${lang.id} driving fields ${drivingIds}`);
  }
}

const seen = new Map();
for (const group of catalog.groups || []) {
  for (const id of group.services) {
    if (!catalog.services.some((service) => service.id === id)) errors.push(`group ${group.id} missing ${id}`);
    seen.set(id, (seen.get(id) || 0) + 1);
  }
}
for (const service of catalog.services) {
  if (!seen.has(service.id)) errors.push(`service ${service.id} is not in a group`);
}
if (seen.get("driving-license-assistance") !== 2) errors.push("driving license must be one record linked from two groups");

const requiredStatus = {
  "driving-license-assistance": "open",
  documents: "open",
  "translate-vi": "open",
  "moto-sale": "open",
  sim: "open",
  "life-help": "open",
  pickup: "open",
  "ship-vn": "open",
  "vn-papers": "open",
  "ship-other": "planned",
  "translate-more": "planned",
  "moto-rental": "planned",
  "goods-rental": "planned",
  "b2b-life": "planned",
};
for (const [id, status] of Object.entries(requiredStatus)) {
  const service = catalog.services.find((item) => item.id === id);
  if (!service || service.status !== status) errors.push(`${id} status should be ${status}`);
}

const forbidden = [
  /NT\$\s*\d/,
  /TWD\s*\d/,
  /最低價\s*\d/,
  /100%/,
  /五星好評/,
  /\b09\d{2}-?\d{3}-?\d{3}\b/,
  /\b09\d{8}\b/,
  /https?:\/\/wa\.me/i,
  /m\.me\//i,
  /免費諮詢/,
  /free consultation/i,
  /42700785/,
  /懿翔實業/,
  /0923-870-421/,
  /fonts\.googleapis\.com/,
  /🇻🇳|🇹🇼|🇮🇩|🇹🇭|🇵🇭|🇺🇸|🇬🇧/,
];

const analytics = JSON.parse(readFileSync(join(root, "data/analytics.json"), "utf8"));
if (analytics.provider !== "goatcounter") errors.push("analytics provider");
if (typeof analytics.site !== "string") errors.push("analytics site must be a string");
if ("endpoint" in analytics || "enabled" in analytics) errors.push("analytics.json must not use endpoint or enabled");
if (/sk-|ghp_|xox[baprs]-|BEGIN |PRIVATE KEY/i.test(JSON.stringify(analytics))) {
  errors.push("analytics.json contains a secret-like value");
}

for (const lang of catalog.langs) {
  const html = readFileSync(join(root, lang.id, "index.html"), "utf8");
  const ui = locales[lang.id];
  if (!html.includes(`hreflang="zh-Hant"`) || !html.includes('hreflang="fil"')) errors.push(`${lang.id} missing hreflang`);
  if (!html.includes(`<link rel="canonical" href="${catalog.siteUrl}/${lang.id}/">`)) errors.push(`${lang.id} canonical`);
  if (!html.includes("@681ydjcz") || !html.includes("https://lin.ee/SQbAREU")) errors.push(`${lang.id} missing LINE`);
  if (!html.includes('id="service-driving-license-assistance"') || !html.includes('data-service="driving-license-assistance"')) {
    errors.push(`${lang.id} missing driving license`);
  }
  if (!html.includes(ui.services["driving-license-assistance"].title)) errors.push(`${lang.id} missing driving title`);
  if (!html.includes('data-entry="true"')) errors.push(`${lang.id} missing shared driving entry`);
  if (
    html.includes('role="radiogroup"') ||
    html.includes('class="flag-grid"') ||
    html.includes('class="flag-btn"') ||
    html.includes('id="countries"') ||
    html.includes('class="country-jump"') ||
    html.includes('id="country-help"')
  ) {
    errors.push(`${lang.id} still has the secondary country filter`);
  }
  if (!html.includes('class="lang-toggle"') || !html.includes('id="lang-menu"')) {
    errors.push(`${lang.id} missing unified language control`);
  }
  if (!html.includes(`data-lang="${lang.id}" data-country="${lang.country}"`)) {
    errors.push(`${lang.id} country is not tied to the language`);
  }
  for (const code of catalog.countryChoices) {
    if (!html.includes(`data-country="${code}"`)) errors.push(`${lang.id} missing country ${code}`);
  }
  for (const item of catalog.langs) {
    if (!html.includes(`href="/${item.id}/?country=${item.country}"`)) {
      errors.push(`${lang.id} missing ${item.id} country link`);
    }
  }
  const langMenu = html.split('class="lang-menu"')[1]?.split("</div>")[0] || "";
  const menuFlags = langMenu.split("flag-svg").length - 1;
  if (menuFlags !== catalog.langs.length) errors.push(`${lang.id} language menu flags ${menuFlags}`);
  if (!langMenu.includes("English") || !langMenu.includes("繁體中文") || !langMenu.includes("Filipino")) {
    errors.push(`${lang.id} language menu lost a native name`);
  }
  for (const service of catalog.services) {
    if (!html.includes(`data-service="${service.id}"`)) errors.push(`${lang.id} dropped service ${service.id}`);
  }
  if (!html.includes('"@type":"FAQPage"') || !html.includes('"@type":"Organization"') || !html.includes('"@type":"Service"')) {
    errors.push(`${lang.id} structured data`);
  }
  if (!html.includes(ui.inquiry.notSent)) errors.push(`${lang.id} missing not-sent notice`);
  if (html.includes('name=\\"passport\\"') || html.includes('type=\\"file\\"')) errors.push(`${lang.id} sensitive field`);
  const rental = html.split('id="service-moto-rental"')[1]?.slice(0, 500) || "";
  if (!rental.includes('data-status="planned"')) errors.push(`${lang.id} rental is not planned`);
  if (!html.includes('data-service="ship-vn"') || !html.includes('data-status="open"')) errors.push(`${lang.id} Vietnam shipping missing`);
  const showPlanned = catalog.showPlannedServices === true;
  if (showPlanned) {
    if (!html.includes('data-show-planned="true"')) errors.push(`${lang.id} planned flag off`);
    if (!html.includes('id="planned"')) errors.push(`${lang.id} planned section missing`);
  } else if (!html.includes('data-show-planned="false"') || !html.includes('id="planned" hidden')) {
    errors.push(`${lang.id} planned section should stay hidden`);
  }
  for (const pattern of forbidden) {
    if (pattern.test(html)) errors.push(`${lang.id} forbidden ${pattern}`);
  }
  if (html.includes("待確認的假") || html.includes("lorem")) errors.push(`${lang.id} placeholder copy`);
  if (html.includes("英文不以單一國旗代表") || /not represented by one flag/i.test(html)) {
    errors.push(`${lang.id} still says English is not one flag`);
  }
  if (!html.includes('name="cp-translation-review" content="not-yet-native-reviewed"')) {
    errors.push(`${lang.id} missing translation review metadata`);
  }
  if (!html.includes('name="referrer" content="strict-origin-when-cross-origin"')) {
    errors.push(`${lang.id} missing referrer policy`);
  }
  if (!html.includes("GoatCounter")) errors.push(`${lang.id} missing analytics notice`);
  if (lang.id === "zh" && (!html.includes("不在瀏覽器放置 cookie") || !html.includes("沒有網站代碼時不會載入"))) {
    errors.push("zh analytics notice");
  }
  if (analytics.site === "" && (html.includes("gc.zgo.at") || html.includes("goatcounter.com/count"))) {
    errors.push(`${lang.id} loads analytics while the site code is empty`);
  }
  if (!html.includes('id="inquiry-confirm"')) errors.push(`${lang.id} missing confirmation`);
  if (!html.includes('id="community"')) errors.push(`${lang.id} missing community`);
  if (!html.includes('href="https://line.me/ti/g2/c8um63-f3JUv4x643EFZShKNiDHQY1UplD-djg"')) errors.push(`${lang.id} line community`);
  if (!html.includes('href="https://www.facebook.com/share/g/1FeefYhL9j/"')) errors.push(`${lang.id} facebook group`);
  const community = html.split('id="community"')[1]?.split("</div>")[0] || "";
  if (!community.includes('target="_blank"') || !community.includes('rel="noopener noreferrer"')) {
    errors.push(`${lang.id} community link attributes`);
  }
  if (/utm_/i.test(community)) errors.push(`${lang.id} community utm`);
  if (/停權|舊網站|合併進 main|suspended account|old website/i.test(html)) errors.push(`${lang.id} internal note`);
  if (lang.id !== "zh") {
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    if (visible.includes("越境代辦")) errors.push(`${lang.id} shows the Chinese brand name`);
  }
  if (!html.includes("data-quick-group=")) errors.push(`${lang.id} quick links are not tied to groups`);
  const ld = JSON.parse(html.split('type="application/ld+json">')[1].split("</script>")[0]);
  const serviceNodes = ld["@graph"].filter((node) => node["@type"] === "Service");
  const openServices = catalog.services.filter((service) => service.status === "open");
  if (serviceNodes.length !== openServices.length) errors.push(`${lang.id} service schema count ${serviceNodes.length}`);
  const openNames = new Set(openServices.map((service) => locales[lang.id].services[service.id].title));
  for (const node of serviceNodes) {
    if (!openNames.has(node.name)) errors.push(`${lang.id} schema service ${node.name}`);
  }
  for (const service of catalog.services.filter((item) => item.status === "planned")) {
    const title = locales[lang.id].services[service.id].title;
    if (serviceNodes.some((node) => node.name === title)) errors.push(`${lang.id} planned service in schema ${title}`);
  }
}

const css = readFileSync(join(root, "assets/css/site.css"), "utf8");
if (!css.includes('html[data-show-planned="false"] .card.is-planned')) errors.push("css does not hide planned services");
if (!css.includes("#06c755") && !css.includes("#06C755")) errors.push("LINE green missing");

const robots = readFileSync(join(root, "robots.txt"), "utf8");
const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
if (!robots.includes(`Sitemap: ${catalog.siteUrl}/sitemap.xml`)) errors.push("robots sitemap");
if (!robots.includes("Disallow: /docs/plans/")) errors.push("robots should keep plans out of crawl");
if (!robots.includes("Disallow: /guide/_preview/")) errors.push("robots should keep preview pages out of crawl");
if (robots.includes("/go/")) errors.push("robots should not mention removed go pages");
if (!sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"')) errors.push("sitemap xhtml");
const sitemapLocs = sitemap.match(/<loc>[^<]+<\/loc>/g) || [];
const expectedLocs = [
  catalog.siteUrl + "/",
  ...catalog.langs.map((lang) => `${catalog.siteUrl}/${lang.id}/`),
  `${catalog.siteUrl}/privacy/`,
  ...catalog.langs.map((lang) => `${catalog.siteUrl}/privacy/${lang.id}/`),
];
for (const loc of expectedLocs) {
  if (!sitemap.includes(`<loc>${loc}</loc>`)) errors.push(`sitemap missing ${loc}`);
}
if (!sitemap.includes("/guide/ezway/zh/") || !sitemap.includes("/guide/ezway/vi/")) errors.push("sitemap missing published ezway guides");
if (sitemap.includes("/guide/ezway/th/") || sitemap.includes("/guide/ezway/en/") || sitemap.includes("/guide/ezway/id/")) {
  errors.push("unreviewed ezway languages must stay out of sitemap");
}
if (sitemap.includes("/guide/_preview")) errors.push("preview pages must stay out of sitemap");
for (const lang of catalog.langs) {
  if (!sitemap.includes(`hreflang="${lang.html}"`)) errors.push(`sitemap hreflang ${lang.html}`);
}
if (!sitemap.includes('hreflang="x-default"')) errors.push("sitemap x-default");
const gate = readFileSync(join(root, "index.html"), "utf8");
if (!gate.includes('name="cp-translation-review" content="not-yet-native-reviewed"')) errors.push("gate metadata");
if (!gate.includes('name="referrer" content="strict-origin-when-cross-origin"')) errors.push("gate referrer");
if (!gate.includes('name="google-site-verification" content="O5v_Vbt6Z-JsQgCpghEn8o48Yh4prPGLoE3jebFfKPs"')) {
  errors.push("root homepage missing search console verification");
}
const notFoundPage = readFileSync(join(root, "404.html"), "utf8");
if (notFoundPage.includes("google-site-verification")) errors.push("404 should not carry the homepage verification tag");
if (!notFoundPage.includes('name="referrer" content="strict-origin-when-cross-origin"')) errors.push("404 referrer");
if (!gate.includes(`<link rel="canonical" href="${catalog.siteUrl}/">`)) errors.push("gate canonical");
for (const lang of catalog.langs) {
  if (!lang.country || !lang.flag) errors.push(`lang ${lang.id} missing country or flag`);
  if (!gate.includes(`href="/${lang.id}/?country=${lang.country}"`)) errors.push(`gate missing ${lang.id} country link`);
}
const rollback = readFileSync(join(root, "docs/ROLLBACK.md"), "utf8");
if (!rollback.includes("v1-before-v2.0") || !rollback.includes("1d640b9cf55a0381c74841ab4f476e55202b7c4f")) {
  errors.push("rollback doc");
}
const cityIds = ["TPE","NTP","TAO","TXG","TNN","KHH","KEL","HSZ","CYI","HSQ","MIA","CHA","NAN","YUN","CYQ","PIF","ILA","HUA","TTT","PEN","KIN","LIE","OTHER"];
for (const lang of catalog.langs) {
  const ids = locales[lang.id].cities.map((city) => city.id).join(",");
  if (ids !== cityIds.join(",")) errors.push(`${lang.id} cities ${ids}`);
}
const flagSpec = {
  tw: { box: "0 0 60 40", colors: ["#FE0000", "#000095"] },
  vn: { box: "0 0 30 20", colors: ["#DA251D", "#FFCD00"] },
  id: { box: "0 0 30 20", colors: ["#CE1126", "#FFFFFF"] },
  th: { box: "0 0 9 6", colors: ["#A51931", "#2D2A4A", "#FFFFFF"] },
  ph: { box: "0 0 200 100", colors: ["#0038A8", "#CE1126", "#FCD116"] },
  all: { box: "0 0 60 40", colors: ["#0F2742"] },
  us: { box: "0 0 190 100", colors: ["#BF0A30", "#FFFFFF", "#002868"] },
};
for (const [code, spec] of Object.entries(flagSpec)) {
  const svg = readFileSync(join(root, "assets/flags", `${code}.svg`), "utf8");
  if (!svg.includes(`viewBox="${spec.box}"`)) errors.push(`flag ${code} ratio`);
  if (!svg.includes('preserveAspectRatio="xMidYMid meet"')) errors.push(`flag ${code} aspect`);
  for (const color of spec.colors) {
    if (!svg.toUpperCase().includes(color.toUpperCase())) errors.push(`flag ${code} color ${color}`);
  }
}

const siteJs = readFileSync(join(root, "assets/js/site.js"), "utf8");
const siteStart = siteJs.indexOf("function acceptedSite");
const siteEnd = siteJs.indexOf("function publicSearch");
if (siteStart < 0 || siteEnd < siteStart) errors.push("acceptedSite missing");
else {
  const acceptedSite = new Function(`${siteJs.slice(siteStart, siteEnd)}\nreturn acceptedSite;`)();
  if (acceptedSite(analytics.site) !== analytics.site.trim()) errors.push("analytics site code is not a public GoatCounter code");
  if (acceptedSite("") !== "" || acceptedSite("   ") !== "") errors.push("blank site code should stay off");
  if (acceptedSite("example") !== "example") errors.push("example site code should be accepted");
  if (acceptedSite("crossing-proxy") !== "crossing-proxy") errors.push("hyphenated site code should be accepted");
  if (acceptedSite("CrossingProxy") !== "") errors.push("uppercase site code should be rejected");
  if (acceptedSite("https://evil.example") !== "" || acceptedSite("../x") !== "") errors.push("site code path should be rejected");
  if (acceptedSite("0123456789abcdef") !== "") errors.push("hex token should be rejected");
  if (acceptedSite("sk-live-secret") !== "") errors.push("secret-shaped site code should be rejected");
}
if (siteJs.includes("sendBeacon")) errors.push("site.js must not send a beacon payload");
if (!siteJs.includes('sessionStorage.setItem("cp-utm-source"')) errors.push("campaign source is not kept in sessionStorage");
if (!siteJs.includes('sessionStorage.setItem("cp-utm-campaign"')) errors.push("campaign name is not kept in sessionStorage");
if (/localStorage\.(set|get)Item\(["']cp-utm-/.test(siteJs)) errors.push("utm must not use localStorage");
if (/document\.cookie\s*=/.test(siteJs)) errors.push("site.js must not set a cookie");
for (const source of ["facebook", "instagram", "threads", "tiktok", "youtube", "line"]) {
  if (!siteJs.includes(`"${source}"`)) errors.push(`analytics source missing ${source}`);
}
if (!siteJs.includes('return "direct"')) errors.push("missing direct source");
if (siteJs.includes("inquiry_copy") || siteJs.includes("output.value")) {
  const trackStart = siteJs.indexOf("function track");
  const trackEnd = siteJs.indexOf("function loadAnalytics");
  const trackBody = siteJs.slice(trackStart, trackEnd);
  if (/output\.value|field\.value|sendBeacon|inquiry-fields/.test(trackBody)) {
    errors.push("analytics track reads form contents");
  }
}
const sensitiveStart = siteJs.indexOf("function looksSensitive");
const sensitiveEnd = siteJs.indexOf("function enteredText");
if (sensitiveStart < 0 || sensitiveEnd < sensitiveStart) errors.push("sensitive detector missing");
else {
  const looksSensitive = new Function(
    "config",
    `${siteJs.slice(sensitiveStart, sensitiveEnd)}\nreturn looksSensitive;`,
  )({ lineId: "@681ydjcz" });
  const allowedSamples = [
    "2026-11-26",
    "2026/11/26",
    "26.11.2026",
    "2026年11月26日",
    "2026年11月",
    "11月26日",
    "20261126",
    "NT$1,200",
    "NT$120000",
    "TWD 12,500.50",
    "$1,234",
    "1,500,000元",
    "300元",
    "0912345678",
    "0912-345-678",
    "02-12345678",
    "+886912345678",
    "訂單 20261126001",
    "Order AB-88421",
    "No. 884213",
    "#20261126",
    "@681ydjcz",
  ];
  const blockedSamples = [
    "A123456789",
    "A812345678",
    "AC12345678",
    "E12345678",
    "護照 123456789",
  ];
  for (const sample of allowedSamples) {
    if (looksSensitive(sample)) errors.push(`false positive ${sample}`);
  }
  for (const sample of blockedSamples) {
    if (!looksSensitive(sample)) errors.push(`missed id ${sample}`);
  }
}

const siteConfig = JSON.parse(readFileSync(join(root, "data/site-config.json"), "utf8"));
if (siteConfig.line_official_url !== "https://lin.ee/Z81XgjRe") errors.push("hub LINE URL must be the owner short link");
if (catalog.line.url !== "https://lin.ee/SQbAREU") errors.push("homepage LINE URL must stay unchanged");
if (siteConfig.ga4_measurement_id) errors.push("GA4 id should stay empty until the owner provides one");
if (siteConfig.affiliate_enabled !== true) errors.push("owner confirmed the card-reader recommendation");
if (siteConfig.hub_nav_enabled !== true) errors.push("hub nav should be visible for the published EZ WAY guide");
if (siteConfig.hub_review_enabled !== false) errors.push("hub review flag should stay off until the owner flips it");
if (siteConfig.service_price_published !== true) errors.push("owner confirmed the on-site help prices");
if (siteConfig.ezway_service_enabled !== true) errors.push("ezway service should follow the owner setting");
if (siteConfig.customer_service_phone !== "0923870421") errors.push("customer service phone");
if (JSON.stringify(siteConfig.service_areas) !== JSON.stringify(["台北市", "新北市", "新竹", "台中"])) errors.push("service areas");
if (!siteConfig.service_price || siteConfig.service_price.one_person !== 350 || siteConfig.service_price.two_or_more !== 300 || siteConfig.service_price.two_or_more_discount !== 50 || siteConfig.service_price.line_friend_discount !== 50) {
  errors.push("service price table");
}
if (siteConfig.service_price?.by_group_size) errors.push("old group-size price table should be removed");
const articles = JSON.parse(readFileSync(join(root, "data/articles.json"), "utf8")).articles;
if (!articles.some((article) => article.article_id === "ezway-zh" && article.review_status === "published")) {
  errors.push("zh EZ WAY article should be published for launch");
}
if (!articles.some((article) => article.article_id === "ezway-vi" && article.review_status === "published")) {
  errors.push("vi EZ WAY article should be published for launch");
}
for (const id of ["ezway-th", "ezway-en", "ezway-id"]) {
  const article = articles.find((item) => item.article_id === id);
  if (!article || article.review_status !== "review") errors.push(`${id} should be in review`);
  if (!article || article.native_review !== "待人工母語校稿") errors.push(`${id} missing native review mark`);
}
for (const lang of catalog.langs) {
  const html = readFileSync(join(root, lang.id, "index.html"), "utf8");
  if (!html.includes(`data-nav="guide"`) || html.includes(`data-nav="guide" hidden`)) errors.push(`${lang.id} hub nav should be visible`);
  if (!html.includes(`/privacy/${lang.id}/`)) errors.push(`${lang.id} missing privacy link`);
}
const hub = readFileSync(join(root, "guide/zh/index.html"), "utf8");
if (hub.includes('name="robots" content="noindex,nofollow"')) errors.push("zh hub with a published guide should be indexable");
if (!hub.includes("生活知識庫")) errors.push("zh hub name");
if (!hub.includes("EZ WAY 外籍人士實名認證圖文教學")) errors.push("zh hub missing the EZ WAY guide link");
if (hub.includes("前往蝦皮購買讀卡機")) errors.push("hub should not show product buttons");
if (hub.includes("https://lin.ee/SQbAREU") || hub.includes("oaMessage") || hub.includes("@681ydjcz")) {
  errors.push("hub must use the owner LINE short link without oaMessage");
}
if (!hub.includes("https://lin.ee/Z81XgjRe")) errors.push("hub missing owner LINE link");
if (!hub.includes("單人 NT$350，兩人以上每人 NT$300") || !hub.includes("加入 LINE 好友折 NT$50") || !hub.includes("0923870421")) {
  errors.push("hub missing approved price wording or phone");
}
if (/NT\$500|NT\$450|NT\$400/.test(hub)) errors.push("hub still shows an old service price");
for (const needle of ["台北市", "新北市", "新竹", "台中", "雙北以外交通費", "預約制", "認證失敗", "不收費", "現金", "銀行轉帳", "LINE Pay", "USDT", "請勿透過社群媒體或客服聊天傳送居留證資料、健保卡密碼或驗證碼"]) {
  if (!hub.includes(needle)) errors.push(`hub missing confirmed service term ${needle}`);
}
if (hub.includes("加 LINE 好友折 NT$50") || /每人再折|即每人 NT\$/.test(hub)) {
  errors.push("hub still shows an old or computed LINE discount");
}
if (hub.includes("https://s.shopee.tw/5LEcXtMqcL")) errors.push("hub should not show the product button");
if (sitemap.includes("/go/") || !sitemap.includes("/guide/ezway/zh/") || !sitemap.includes("/guide/ezway/vi/") || sitemap.includes("/guide/ezway/th/") || sitemap.includes("/guide/ezway/en/") || sitemap.includes("/guide/ezway/id/")) {
  errors.push("sitemap should list zh/vi guides only");
}
const products = JSON.parse(readFileSync(join(root, "data/products.json"), "utf8")).products;
const reader = products.find((item) => item.product_id === "ezway-card-reader-001");
if (!reader || reader.affiliate_url !== "https://s.shopee.tw/5LEcXtMqcL") {
  errors.push("card reader product record");
}
const disclosureText = /聯盟行銷|聯盟揭露|分潤|佣金|affiliate disclosure|tiếp thị liên kết|hoa hồng|pengungkapan afiliasi|tautan afiliasi|komisi|ลิงก์พันธมิตร|ค่าคอมมิชชัน|ข้อความเปิดเผย|affiliate link/i;
for (const lang of ["zh", "vi", "th", "en", "id"]) {
  const html = readFileSync(join(root, "guide/ezway", lang, "index.html"), "utf8");
  const launchReady = lang === "zh" || lang === "vi";
  if (launchReady && html.includes('name="robots" content="noindex,nofollow"')) errors.push(`${lang} launch article should be indexable`);
  if (!launchReady && !html.includes('name="robots" content="noindex,nofollow"')) errors.push(`${lang} review article should stay noindex`);
  if (!html.includes('data-guide-page="article"')) errors.push(`${lang} EZ WAY page should be a full article`);
  const buttons = html.split('data-affiliate="ezway-card-reader-001"').length - 1;
  if (buttons !== 1) errors.push(`${lang} product buttons ${buttons}`);
  if (!html.includes('href="https://s.shopee.tw/5LEcXtMqcL"') || !html.includes('rel="sponsored nofollow noopener"') || !html.includes('target="_blank"')) {
    errors.push(`${lang} product link attributes`);
  }
  if (!html.includes("affiliate-note")) errors.push(`${lang} missing affiliate disclosure`);
  if (!html.includes("data-zoom-src=")) errors.push(`${lang} missing tap-to-zoom images`);
  if (!html.includes("NT$350") || !html.includes("NT$300") || !html.includes("NT$50")) errors.push(`${lang} missing approved service price`);
  if (!html.includes("USDT") || !html.includes("LINE Pay")) errors.push(`${lang} missing confirmed payment methods`);
  if (!html.includes('class="caution privacy-warn"')) errors.push(`${lang} missing the no-send-secrets warning`);
  if (/3 個工作天|3 ngày làm việc|3 working days|3 hari kerja|3 วันทำการ/.test(html)) {
    errors.push(`${lang} still states an unverified three-working-day review time`);
  }
  if (html.includes("Cục Bảo hiểm Y tế")) errors.push(`${lang} still uses the old Vietnamese NHIA name`);
  if (!html.includes("一般型晶片讀卡機")) errors.push(`${lang} missing official reader criterion`);
  for (const needle of ["step-01", "step-11", "step-15", "https://gov.tw/Zr7", "https://gov.tw/999", "會員註冊", "待插卡驗證", "海關實名委任", "出倉處理"]) {
    if (!html.includes(needle)) errors.push(`${lang} missing PDF guide text ${needle}`);
  }
  for (const needle of ["2099-12-31", "通訊門號", "身分證字號", "一般型晶片讀卡機", "class=\"tip\""]) {
    if (!html.includes(needle)) errors.push(`${lang} missing official reminder ${needle}`);
  }
  if (html.includes('id="maintenance"')) errors.push(`${lang} maintenance notice should stay hidden unless the official dated notice is current`);
  if (!html.includes("step-03.webp") || !html.includes("step-08.webp") || !html.includes("step-12.webp")) {
    errors.push(`${lang} missing PDF step images`);
  }
  if (!html.includes("02-7735-2812") || !html.includes("https://lin.ee/Z81XgjRe")) errors.push(`${lang} missing official phone or LINE`);
  if (!html.includes("「會員註冊」") && !html.includes("會員註冊")) errors.push(`${lang} missing Chinese UI label`);
  if (html.includes("<iframe") || html.includes('http-equiv="refresh"') || html.includes("/go/card-reader")) {
    errors.push(`${lang} article must not auto-redirect`);
  }
  if (!disclosureText.test(html)) errors.push(`${lang} article missing affiliate disclosure`);
  if (lang !== "zh" && lang !== "vi") {
    if (!html.includes('name="cp-native-review" content="待人工母語校稿"')) errors.push(`${lang} missing hidden native review mark`);
    if (html.includes(">待人工母語校稿<")) errors.push(`${lang} native review mark is visible`);
  }
  for (const other of ["zh", "vi", "th", "en", "id"]) {
    if (!html.includes(`/guide/ezway/${other}/`)) errors.push(`${lang} missing hreflang or language link for ${other}`);
  }
}
const ezwayZh = readFileSync(join(root, "guide/ezway/zh/index.html"), "utf8");
const ezwayVi = readFileSync(join(root, "guide/ezway/vi/index.html"), "utf8");
if (!ezwayZh.includes("請洽官方客服")) errors.push("zh article missing official-help wording");
if (!ezwayVi.includes("vui lòng liên hệ tổng đài chính thức")) errors.push("vi article missing official-help wording");
if (!ezwayVi.includes("Cơ quan Bảo hiểm Y tế (健保署)")) errors.push("vi article missing the glossary NHIA name");
if (!ezwayZh.includes("加入 LINE 好友折 NT$50")) errors.push("zh article missing the LINE discount phrase");
if (!ezwayZh.includes('<link rel="canonical" href="https://crossing-proxy-taiwan.github.io/guide/ezway/zh/">')) {
  errors.push("zh article canonical must stay clean");
}
if (!ezwayVi.includes('<link rel="canonical" href="https://crossing-proxy-taiwan.github.io/guide/ezway/vi/">')) {
  errors.push("vi article canonical must stay clean");
}
if (!ezwayZh.includes("前往蝦皮購買讀卡機")) errors.push("zh missing Shopee button label");
if (!ezwayVi.includes("Mua đầu đọc thẻ trên Shopee")) errors.push("vi missing Shopee button label");
if (/momo\.tw|pchome\.com|books\.com\.tw/i.test(ezwayZh + ezwayVi)) errors.push("article must not link other ecommerce platforms");
if (ezwayZh.includes('"@type":"FAQPage"') && ezwayZh.includes("沒有健保卡怎麼辦？") && ezwayZh.includes('"name":"沒有健保卡怎麼辦？"')) {
  errors.push("unverified FAQ must not enter FAQPage JSON-LD");
}
const privacy = readFileSync(join(root, "privacy/zh/index.html"), "utf8");
if (!privacy.includes("不是政府機關網站")) errors.push("privacy missing non-government notice");
if (!privacy.includes("單人 NT$350，兩人以上每人 NT$300") || !privacy.includes("加入 LINE 好友折 NT$50")) {
  errors.push("privacy missing approved price wording");
}
for (const needle of ["台北市", "新北市", "新竹", "台中", "USDT", "預約制", "認證失敗不收費", "請勿透過社群媒體或客服聊天傳送居留證資料、健保卡密碼或驗證碼"]) {
  if (!privacy.includes(needle)) errors.push(`privacy missing confirmed service term ${needle}`);
}
for (const lang of catalog.langs) {
  const page = readFileSync(join(root, "privacy", lang.id, "index.html"), "utf8");
  const home = readFileSync(join(root, lang.id, "index.html"), "utf8");
  if (disclosureText.test(home)) errors.push(`${lang.id} homepage still shows disclosure text`);
  if (/NT\$500|NT\$450|NT\$400/.test(page)) errors.push(`${lang.id} privacy page still shows an old service price`);
}
for (const lang of ["zh", "vi", "th", "en", "id", "fil"]) {
  const hubPage = readFileSync(join(root, "guide", lang, "index.html"), "utf8");
  if (/NT\$500|NT\$450|NT\$400/.test(hubPage)) errors.push(`${lang} hub still shows an old service price`);
  if (!hubPage.includes("NT$350") || !hubPage.includes("NT$300") || !hubPage.includes("NT$50") || !hubPage.includes("https://lin.ee/Z81XgjRe")) {
    errors.push(`${lang} hub missing approved price or LINE link`);
  }
}
for (const lang of ["zh", "vi", "th", "en", "id"]) {
  const article = readFileSync(join(root, "guide/ezway", lang, "index.html"), "utf8");
  if (/NT\$500|NT\$450|NT\$400/.test(article)) errors.push(`${lang} article still shows an old service price`);
  if (article.includes('"@type":"FAQPage"') && /NT\$500|NT\$450|NT\$400/.test(article)) {
    errors.push(`${lang} FAQPage still contains an old service price`);
  }
}
if (privacy.includes("googletagmanager.com") || hub.includes("googletagmanager.com")) {
  errors.push("GA4 must not load without a measurement id");
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`Checked ${catalog.langs.length} locales, ${catalog.services.length} services, and generated pages.`);
console.log(`Locale files: ${readdirSync(join(root, "data/locales")).join(", ")}`);
