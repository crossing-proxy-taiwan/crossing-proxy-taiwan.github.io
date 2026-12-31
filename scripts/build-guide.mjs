import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const preview = process.argv.includes("--preview");

const catalog = JSON.parse(readFileSync(join(root, "data/catalog.json"), "utf8"));
const site = JSON.parse(readFileSync(join(root, "data/site-config.json"), "utf8"));
const articlesFile = JSON.parse(readFileSync(join(root, "data/articles.json"), "utf8"));
const productsFile = JSON.parse(readFileSync(join(root, "data/products.json"), "utf8"));
const servicesFile = JSON.parse(readFileSync(join(root, "data/services.json"), "utf8"));
const uiAll = JSON.parse(readFileSync(join(root, "data/guide-ui.json"), "utf8"));
const privacyAll = JSON.parse(readFileSync(join(root, "data/privacy-ui.json"), "utf8"));
const previewFixture = preview
  ? JSON.parse(readFileSync(join(root, "tests/fixtures/preview-article.json"), "utf8"))
  : { articles: [], products: [] };

const LANG_ALIAS = { "zh-tw": "zh", zh: "zh", vi: "vi", en: "en", id: "id", th: "th", fil: "fil" };

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function jsonScript(value) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

function siteLang(code) {
  return LANG_ALIAS[code] || code;
}

function langMeta(id) {
  return catalog.langs.find((lang) => lang.id === id);
}

function flagInline(code) {
  const raw = readFileSync(join(root, "assets/flags", `${code.toLowerCase()}.svg`), "utf8").trim();
  return raw.replace("<svg", '<svg class="flag-svg" aria-hidden="true" focusable="false"');
}

function caret() {
  return `<svg class="lang-caret" viewBox="0 0 12 8" aria-hidden="true" focusable="false"><path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function publishedArticles(list) {
  return list.filter((article) => article.review_status === "published" && article.title && article.slug);
}

function reviewArticles(list) {
  return list.filter((article) => article.review_status === "review" && article.title && article.slug);
}

function builtArticles(list) {
  return list.filter((article) => ["published", "review"].includes(article.review_status) && article.title && article.slug);
}

function listedArticles(list) {
  const published = publishedArticles(list);
  if (site.hub_review_enabled === true) return [...published, ...reviewArticles(list)];
  return published;
}

function articlePublic(article) {
  if (article.review_status === "published") return true;
  return article.review_status === "review" && site.hub_review_enabled === true;
}

function previewArticles() {
  return preview ? previewFixture.articles : [];
}

function hubArticles() {
  return preview ? previewArticles() : publishedArticles(articlesFile.articles);
}

function articleLanguages(slug, list) {
  return [...new Set(list.filter((article) => article.slug === slug).map((article) => siteLang(article.language)))];
}

function publicProducts(list) {
  if (site.affiliate_enabled !== true) return [];
  return list.filter((product) => product.status === "active" && product.affiliate_url);
}

function bookingText(lang) {
  const ui = uiAll[lang] || uiAll.en;
  if (lang === "vi") return ui.bookingPrefillVi || uiAll.vi.bookingPrefillVi;
  return ui.bookingPrefillZh || uiAll.zh.bookingPrefillZh;
}

function hubLineUrl() {
  return site.line_official_url;
}

function socialList() {
  return Array.isArray(site.socials) ? site.socials : [];
}

function sameAs() {
  return [hubLineUrl(), ...socialList().map((item) => item.url)];
}

function serviceTitle(service, lang) {
  return service[`title_${lang}`] || service.title_zh || service.service_id;
}

function serviceFactsHtml(lang) {
  const ui = uiAll[lang] || uiAll.en;
  if (site.ezway_service_enabled !== true) return "";
  const price = site.service_price || {};
  const areas = (site.service_areas || []).join(lang === "zh" ? "、" : ", ");
  const pay = (site.service_payment_methods || []).join(lang === "zh" ? "、" : ", ");
  const phone = site.customer_service_phone || "";
  const quote = site.service_price_published === true
    ? ""
    : `<p class="price-quote">${esc(ui.priceQuote || "私訊報價")}</p>`;
  const publishedPrices = site.service_price_published === true
    ? `<p>${esc(String(ui.priceOne || "").replaceAll("{one}", String(price.one_person ?? "")))}</p>
    <p>${esc(String(ui.priceGroup || "").replaceAll("{discount}", String(price.two_or_more_discount ?? "")).replaceAll("{group}", String(price.two_or_more ?? "")))}</p>
    <p class="line-discount">${esc(String(ui.lineFriendDiscount || "").replaceAll("{line}", String(price.line_friend_discount ?? "")))} <a class="button button-line" href="${esc(hubLineUrl())}" data-line-click="line-discount" target="_blank" rel="noopener noreferrer">LINE</a></p>`
    : `<p class="line-discount"><a class="button button-line" href="${esc(hubLineUrl())}" data-line-click="line-discount" target="_blank" rel="noopener noreferrer">LINE</a></p>`;
  return `${quote}
    ${publishedPrices}
    <p>${esc(ui.areasLabel)}：${esc(areas)}</p>
    <p>${esc(ui.hoursLabel)}：${esc(site.service_hours || "")}</p>
    <p>${esc(ui.travelLabel)}：${esc(site.service_travel_fee_outside_taipei_metro || "")}</p>
    <p>${esc(ui.failLabel)}：${esc(ui.failValue)}</p>
    <p>${esc(ui.payLabel)}：${esc(pay)}</p>
    <p>${esc(ui.privacyService)}</p>
    ${phone ? `<p>${esc(ui.phoneLabel)}：<a href="tel:${esc(phone)}">${esc(phone)}</a></p>` : ""}`;
}

function hreflangHub() {
  const lines = catalog.langs.map(
    (lang) => `<link rel="alternate" hreflang="${esc(lang.html)}" href="${site.website_url}/guide/${lang.id}/">`,
  );
  lines.push(`<link rel="alternate" hreflang="x-default" href="${site.website_url}/guide/">`);
  return lines.join("\n");
}

function hreflangArticle(slug, langs) {
  const lines = langs.map((id) => {
    const lang = langMeta(id);
    return `<link rel="alternate" hreflang="${esc(lang.html)}" href="${site.website_url}/guide/${slug}/${id}/">`;
  });
  const fallback = langs.includes("vi") ? "vi" : langs[0];
  lines.push(`<link rel="alternate" hreflang="x-default" href="${site.website_url}/guide/${slug}/${fallback}/">`);
  return lines.join("\n");
}

function hreflangPrivacy() {
  const lines = catalog.langs.map(
    (lang) => `<link rel="alternate" hreflang="${esc(lang.html)}" href="${site.website_url}/privacy/${lang.id}/">`,
  );
  lines.push(`<link rel="alternate" hreflang="x-default" href="${site.website_url}/privacy/">`);
  return lines.join("\n");
}

function langMenu(currentId, ui, hrefFor) {
  const current = langMeta(currentId);
  const links = catalog.langs
    .map((lang) => {
      const selected = lang.id === currentId ? ' aria-current="page"' : "";
      return `<a href="${hrefFor(lang)}" hreflang="${esc(lang.html)}" lang="${esc(lang.html)}" data-lang-switch${selected}>${flagInline(lang.flag)}<span>${esc(lang.native)}</span></a>`;
    })
    .join("");
  return `<div class="lang">
    <button type="button" class="lang-toggle" aria-expanded="false" aria-haspopup="true" aria-controls="lang-menu" aria-label="${esc(ui.menu)}: ${esc(current.native)}">${flagInline(current.flag)}<span class="lang-current">${esc(current.native)}</span>${caret()}</button>
    <div class="lang-menu" id="lang-menu" hidden>${links}</div>
  </div>`;
}

function header(langId, ui, hrefFor) {
  const lang = langMeta(langId);
  return `<a class="skip" href="#main">${esc(ui.skip)}</a>
<header class="top">
  <a class="brand" href="/${lang.id}/">
    <span class="mark" aria-hidden="true">CP</span>
    <span>
      ${lang.id === "zh" ? `<strong>${esc(site.brand_name_zh)}</strong><em>${esc(site.brand_name)}</em>` : `<strong>${esc(site.brand_name)}</strong>`}
    </span>
  </a>
  <button type="button" class="fold-button" aria-expanded="false" aria-controls="menu"><span></span><span class="visually-hidden">${esc(ui.menu)}</span></button>
  <div id="menu" class="menu">
    <nav class="nav" aria-label="${esc(ui.menu)}">
      <a href="/guide/${lang.id}/">${esc(ui.hubName)}</a>
      <a href="/${lang.id}/">${esc(ui.backHome)}</a>
    </nav>
    <div class="tools">
      ${langMenu(langId, ui, hrefFor)}
      <a class="line-link" href="${esc(hubLineUrl())}" data-line-click="header" target="_blank" rel="noopener noreferrer">LINE</a>
    </div>
  </div>
</header>`;
}

function footer(langId, ui) {
  const socials = socialList()
    .map((item) => `<li><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.id)}</a></li>`)
    .join("");
  return `<footer class="guide-foot">
  <p class="notice">${esc(ui.nonGovernment)}</p>
  <ul class="socials-guide">${socials}</ul>
  <p><a href="/privacy/${langId}/">${esc(ui.privacyLink)}</a></p>
  <p><a href="/${langId}/">${esc(ui.backHome)}</a></p>
  <p>${langId === "zh" ? `${esc(site.brand_name_zh)} · ${esc(site.brand_name)}` : esc(site.brand_name)}</p>
</footer>
<a class="float-line button button-line" href="${esc(hubLineUrl())}" data-line-click="float" target="_blank" rel="noopener noreferrer">LINE</a>
<a class="mobile-line button button-line" href="${esc(hubLineUrl())}" data-line-click="mobile-float" target="_blank" rel="noopener noreferrer">LINE</a>`;
}

function head({ lang, title, description, canonical, hreflang, robots, jsonLd, ogType, nativeReview }) {
  const meta = langMeta(lang);
  return `<!DOCTYPE html>
<html lang="${esc(meta.html)}" data-lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="cp-translation-review" content="not-yet-native-reviewed">
${nativeReview ? `<meta name="cp-native-review" content="${esc(nativeReview)}">` : ""}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${robots ? `<meta name="robots" content="${esc(robots)}">` : ""}
<link rel="canonical" href="${esc(canonical)}">
${hreflang}
<meta property="og:type" content="${esc(ogType || "website")}">
<meta property="og:locale" content="${esc(meta.og)}">
<meta property="og:site_name" content="${esc(site.brand_name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${site.website_url}/assets/images/og-share.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${site.website_url}/assets/images/og-share.png">
<meta name="theme-color" content="#0F2742">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/css/site.css">
<link rel="stylesheet" href="/assets/css/guide.css">
${jsonLd ? `<script type="application/ld+json">${jsonScript(jsonLd)}</script>` : ""}
</head>`;
}

function configScript(lang, extra) {
  const ui = uiAll[lang];
  return `<script type="application/json" id="guide-config">${jsonScript({
    language: lang,
    ga4MeasurementId: site.ga4_measurement_id || "",
    copied: ui.copied,
    copyFailed: ui.copyFailed,
    imageZoom: ui.imageZoom || "",
    imageClose: ui.imageClose || "",
    ...extra,
  })}</script>
<script src="/assets/js/guide-track.js" defer></script>
<script src="/assets/js/guide.js" defer></script>`;
}

function chooserPage({ title, lead, links, canonical, hreflang, robots }) {
  const items = links
    .map(
      (item) =>
        `<a class="gate-link" href="${esc(item.href)}" hreflang="${esc(item.html)}" lang="${esc(item.html)}">${flagInline(item.flag)}<span>${esc(item.label)}</span></a>`,
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(lead)}">
${robots ? `<meta name="robots" content="${esc(robots)}">` : ""}
<link rel="canonical" href="${esc(canonical)}">
${hreflang}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(lead)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${site.website_url}/assets/images/og-share.png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/css/site.css">
<meta name="theme-color" content="#0F2742">
</head>
<body class="gate-body">
<main class="gate">
  <p class="mark mark-lg" aria-hidden="true">CP</p>
  <p class="eyebrow">${esc(site.brand_name)}</p>
  <h1>${esc(title)}</h1>
  <p class="lead">${esc(lead)}</p>
  <p class="notice">${esc(uiAll.zh.nonGovernment)}</p>
  <div class="gate-links">${items}</div>
</main>
</body>
</html>
`;
}

function productCopy(product, lang, field) {
  return product[`${field}_${lang}`] || product[`${field}_zh`] || "";
}

function productBlocks(lang, article, products, placement) {
  const ui = uiAll[lang] || uiAll.en;
  const related = publicProducts(products).filter((product) => (article.related_products || []).includes(product.product_id));
  if (!related.length) return "";
  const cards = related
    .map((product) => {
      const title = productCopy(product, lang, "title");
      const description = productCopy(product, lang, "description");
      const button = ui.productButton || uiAll.zh.productButton;
      const label = ui.productsTitle || uiAll.zh.productsTitle;
      return `<article class="product-card" data-product="${esc(product.product_id)}" data-placement="${esc(placement)}">
        ${product.image_url ? `<img src="${esc(product.image_url)}" alt="${esc(title)}">` : ""}
        <h3>${esc(label)}：${esc(title)}</h3>
        <p>${esc(description)}</p>
        <p><a class="button" href="${esc(product.affiliate_url)}" data-affiliate="${esc(product.product_id)}" data-placement="${esc(placement)}" target="_blank" rel="sponsored nofollow noopener">${esc(button)}</a></p>
      </article>`;
    })
    .join("");
  return `<aside class="product-slot" data-product-placement="${esc(placement)}">${cards}</aside>`;
}

function serviceBlock(lang, article) {
  const ui = uiAll[lang] || uiAll.en;
  const related = servicesFile.services.filter((service) =>
    article ? (article.related_services || []).includes(service.service_id) || service.service_id === "ezway-home" : true,
  );
  const list = related.length ? related : servicesFile.services;
  if (!list.length) return "";
  const enabled = site.ezway_service_enabled === true;
  return list
    .map((service) => {
      const title = serviceTitle(service, lang);
      const message = bookingText(lang);
      const booking = enabled
        ? `${serviceFactsHtml(lang)}
           <p><a class="button button-line" href="${esc(hubLineUrl())}" data-service-booking="${esc(service.service_id)}" target="_blank" rel="noopener noreferrer">${esc(ui.serviceButton)}</a></p>
           <label class="preview-label" for="booking-message">${esc(ui.copyMessage)}</label>
           <textarea id="booking-message" class="copy-box" readonly>${esc(message)}</textarea>
           <p><button type="button" class="button button-quiet" id="copy-booking">${esc(ui.copyMessage)}</button></p>
           <p id="copy-status" role="status"></p>`
        : `<p>${esc(ui.consultOnly)}</p>
           <p><a class="button button-line" href="${esc(hubLineUrl())}" data-line-click="service" data-service-id="${esc(service.service_id)}" target="_blank" rel="noopener noreferrer">LINE</a></p>`;
      return `<section class="guide-section" id="service"><h2>${esc(ui.servicesTitle)}</h2>
        <article class="service-card">
          <h3>${esc(title)}</h3>
          ${booking}
        </article>
      </section>`;
    })
    .join("");
}

function pendingTranslationPage(langId) {
  const ui = uiAll[langId] || uiAll.en;
  const canonical = `${site.website_url}/guide/ezway/${langId}/`;
  return `${head({
    lang: langId,
    title: `${ui.hubName}｜EZ WAY`,
    description: ui.notReady,
    canonical,
    hreflang: hreflangArticle("ezway", ["zh", "vi"]),
    robots: "noindex,nofollow",
    jsonLd: null,
  })}
<body class="guide-body" data-guide-page="pending-translation">
${header(langId, ui, (item) => (item.id === "zh" || item.id === "vi" ? `/guide/ezway/${item.id}/` : `/guide/${item.id}/`))}
<main id="main" class="guide-wrap">
  <h1>EZ WAY</h1>
  <p class="notice">${esc(ui.notReady)}</p>
  <p><a href="/guide/ezway/zh/">繁體中文</a> · <a href="/guide/ezway/vi/">Tiếng Việt</a></p>
  <p><a href="/guide/${langId}/">${esc(ui.hubName)}</a></p>
</main>
${footer(langId, ui)}
${configScript(langId, {})}
</body>
</html>
`;
}

function renderSection(section) {
  const blocks = (section.blocks || [])
    .map((block) => {
      if (block.type === "p") return `<p>${esc(block.text)}</p>`;
      if (block.type === "ul") return `<ul>${(block.items || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
      if (block.type === "ol") return `<ol>${(block.items || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ol>`;
      if (block.type === "note") return `<p class="notice">${esc(block.text)}</p>`;
      if (block.type === "warn") return `<p class="caution">${esc(block.text)}</p>`;
      if (block.type === "tip") {
        const links = (block.links || [])
          .map((item) => `<a href="${esc(item.url)}" data-official-link target="_blank" rel="noopener noreferrer">${esc(item.label)}</a>`)
          .join(" ");
        return `<p class="tip">${esc(block.text)}${links ? ` ${links}` : ""}</p>`;
      }
      if (block.type === "step") {
        const image = block.image
          ? `<figure class="article-figure"><button type="button" class="image-zoom" data-zoom-src="${esc(block.image.src)}" data-zoom-alt="${esc(block.image.alt)}"><img src="${esc(block.image.src)}" alt="${esc(block.image.alt)}"></button><figcaption>${esc(block.image.caption || "")}</figcaption></figure>`
          : "";
        const extra = (block.images || [])
          .map((item) => `<figure class="article-figure"><button type="button" class="image-zoom" data-zoom-src="${esc(item.src)}" data-zoom-alt="${esc(item.alt)}"><img src="${esc(item.src)}" alt="${esc(item.alt)}"></button><figcaption>${esc(item.caption || "")}</figcaption></figure>`)
          .join("");
        return `<article class="guide-step" id="step-${esc(block.no)}"><p class="step-no">${esc(block.no)}</p><h3>${esc(block.title)}</h3><p>${esc(block.text)}</p>${image}${extra}</article>`;
      }
      if (block.type === "table") {
        const head = (block.headers || []).map((cell) => `<th>${esc(cell)}</th>`).join("");
        const rows = (block.rows || [])
          .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`)
          .join("");
        return `<table class="price-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
      }
      if (block.type === "image") {
        return `<figure class="article-figure"><img src="${esc(block.src)}" alt="${esc(block.alt)}"><figcaption>${esc(block.caption)}</figcaption></figure>`;
      }
      if (block.type === "links") {
        return `<ul>${(block.items || [])
          .map((item) => `<li><a href="${esc(item.url)}" data-official-link target="_blank" rel="noopener noreferrer">${esc(item.label)}</a></li>`)
          .join("")}</ul>`;
      }
      return "";
    })
    .join("");
  return `<section class="guide-section" id="${esc(section.id)}"><h2>${esc(section.title)}</h2>${blocks}</section>`;
}

function articlePage(article, siblings, products, robots) {
  const lang = siteLang(article.language);
  const ui = uiAll[lang] || uiAll.en;
  const canonical = `${site.website_url}/guide/${article.slug}/${lang}/`;
  const langs = articleLanguages(article.slug, siblings);
  const verifiedFaq = (article.faq || []).filter((item) => item.verified !== false);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: ui.backHome, item: `${site.website_url}/${lang}/` },
          { "@type": "ListItem", position: 2, name: ui.hubName, item: `${site.website_url}/guide/${lang}/` },
          { "@type": "ListItem", position: 3, name: article.title, item: canonical },
        ],
      },
      {
        "@type": "Article",
        headline: article.title,
        description: article.description,
        dateModified: article.updated_at,
        datePublished: article.published_at,
        inLanguage: langMeta(lang).html,
        mainEntityOfPage: canonical,
        author: { "@type": "Organization", name: site.brand_name, sameAs: sameAs() },
        publisher: { "@type": "Organization", name: site.brand_name, logo: `${site.website_url}/favicon.svg`, sameAs: sameAs() },
        image: `${site.website_url}/assets/images/og-share.png`,
      },
      ...(verifiedFaq.length
        ? [
            {
              "@type": "FAQPage",
              mainEntity: verifiedFaq.map((item) => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
              })),
            },
          ]
        : []),
    ],
  };
  const tocItems = article.sections && article.sections.length
    ? article.sections.map((section) => [section.id, section.title])
    : [
        ["audience", ui.audience],
        ["preparation", ui.preparation],
        ["steps", ui.steps],
        ["faq", ui.faq],
        ["sources", ui.sources],
      ];
  const toc = tocItems.map(([id, label]) => `<li><a href="#${esc(id)}">${esc(label)}</a></li>`).join("");
  const steps = (article.steps || [])
    .map((step, index) => {
      const image = step.image
        ? `<img src="${esc(step.image)}" alt="${esc(step.image_alt || step.title)}">`
        : "";
      return `<article class="step-card" id="step-${index + 1}">
        <p class="step-no">${index + 1}</p>
        <h3>${esc(ui.stepLabel)} ${index + 1} · ${esc(step.title)}</h3>
        ${image}
        <p>${esc(step.text)}</p>
        ${step.caution ? `<p class="caution"><strong>${esc(ui.caution)}</strong> ${esc(step.caution)}</p>` : ""}
        ${step.error ? `<p class="common-error"><strong>${esc(ui.commonError)}</strong> ${esc(step.error)}</p>` : ""}
      </article>`;
    })
    .join("");
  const faq = (article.faq || [])
    .map(
      (item) => `<details class="faq"><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`,
    )
    .join("");
  const sources = (article.official_sources || [])
    .map(
      (source) =>
        `<li><a href="${esc(source.url)}" data-official-link target="_blank" rel="noopener noreferrer">${esc(source.name)}</a> · ${esc(ui.accessed)} ${esc(source.accessed || "")}</li>`,
    )
    .join("");
  const related = (article.related_articles || [])
    .map((id) => siblings.find((item) => item.article_id === id && siteLang(item.language) === lang))
    .filter(Boolean)
    .map(
      (item) =>
        `<li><a href="/guide/${esc(item.slug)}/${lang}/" data-related-article="${esc(item.article_id)}">${esc(item.title)}</a></li>`,
    )
    .join("");
  const hrefFor = (item) =>
    langs.includes(item.id) ? `/guide/${article.slug}/${item.id}/` : `/guide/${item.id}/`;

  return `${head({
    lang,
    title: `${article.title}｜${ui.hubName}`,
    description: article.description,
    canonical,
    hreflang: hreflangArticle(article.slug, langs),
    robots,
    jsonLd,
    ogType: "article",
    nativeReview: article.native_review || "",
  })}
<body class="guide-body" data-guide-page="article" data-article-id="${esc(article.article_id)}">
${header(lang, ui, hrefFor)}
<main id="main" class="guide-wrap">
  <nav class="breadcrumb" aria-label="breadcrumb">
    <a href="/${lang}/">${esc(ui.backHome)}</a><span>/</span>
    <a href="/guide/${lang}/">${esc(ui.hubName)}</a><span>/</span>
    <span>${esc(article.title)}</span>
  </nav>
  <p class="notice">${esc(ui.nonGovernment)}</p>
  <h1>${esc(article.title)}</h1>
  <p>${esc(ui.updated)} ${esc(article.updated_at || "")}</p>
  <p class="official-note">${esc(article.disclaimer || ui.officialNotice)}</p>
  ${article.lead ? `<p class="lead">${esc(article.lead)}</p>` : ""}
  ${article.dated_notice ? `<p class="notice" id="maintenance">${esc(article.dated_notice)}</p>` : ""}
  <p><button type="button" class="button button-quiet" id="share-page">${esc(ui.share)}</button></p>
  <nav class="guide-section" id="toc"><h2>${esc(ui.toc)}</h2><ol class="toc-list">${toc}</ol></nav>
  <section class="guide-section" id="audience"><h2>${esc(ui.audience)}</h2><p>${esc(article.audience || "")}</p></section>
  ${article.sections && article.sections.length ? article.sections.map((section) => renderSection(section)).join("\n") : `
  <section class="guide-section" id="preparation"><h2>${esc(ui.preparation)}</h2><ul>${(article.preparation || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ul></section>
  <section class="guide-section" id="steps"><h2>${esc(ui.steps)}</h2>${steps}</section>`}
  <section class="guide-section" id="free-help"><h2>${esc(ui.freeHelp)}</h2><p>${esc(article.free_help || "")}</p></section>
  <section class="guide-section" id="faq"><h2>${esc(ui.faq)}</h2>${faq}</section>
  ${productBlocks(lang, article, products, "article-bottom")}
  ${serviceBlock(lang, article)}
  ${related ? `<section class="guide-section" id="related"><h2>${esc(ui.related)}</h2><ul>${related}</ul></section>` : ""}
  <section class="guide-section" id="sources"><h2>${esc(ui.sources)}</h2><ul class="source-list">${sources}</ul></section>
  <div id="article-end"></div>
</main>
${footer(lang, ui)}
${configScript(lang, { articleId: article.article_id })}
</body>
</html>
`;
}

function hubPage(langId, articles, products) {
  const ui = uiAll[langId];
  const langArticles = articles.filter((article) => siteLang(article.language) === langId);
  const categories = [...new Set(langArticles.map((article) => article.category))];
  const robots = langArticles.length && (site.hub_nav_enabled || site.hub_review_enabled) ? "" : "noindex,nofollow";
  const canonical = `${site.website_url}/guide/${langId}/`;
  const chips = categories
    .map(
      (id) =>
        `<button type="button" class="chip" data-category-filter="${esc(id)}" aria-pressed="false">${esc(ui.categories[id] || id)}</button>`,
    )
    .join("");
  const cards = langArticles
    .map((article) => {
      const search = [article.title, article.description, ...(article.keywords || []), ui.categories[article.category] || ""]
        .join(" ")
        .toLowerCase();
      return `<article class="article-card" data-article-card data-category="${esc(article.category)}" data-search="${esc(search)}">
        <p>${esc(ui.categories[article.category] || article.category)}</p>
        <h3><a href="/guide/${esc(article.slug)}/${langId}/">${esc(article.hub_title || article.title)}</a></h3>
        <p>${esc(article.description)}</p>
        <p>${esc(ui.updated)} ${esc(article.updated_at || "")}</p>
      </article>`;
    })
    .join("");
  const latest = [...langArticles]
    .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))
    .slice(0, 5)
    .map((article) => `<li><a href="/guide/${esc(article.slug)}/${langId}/">${esc(article.hub_title || article.title)}</a></li>`)
    .join("");
  const visibleProducts = publicProducts(products).filter((product) =>
    langArticles.some((article) => (article.related_products || []).includes(product.product_id)),
  );
  const productHtml = visibleProducts.length
    ? visibleProducts
        .map((product) => {
          const title = langId === "vi" ? product.title_vi : product.title_zh;
          return `<article class="product-card"><h3>${esc(title)}</h3></article>`;
        })
        .join("")
    : "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: ui.hubName,
    description: ui.hubDescription,
    url: canonical,
    isPartOf: { "@type": "WebSite", name: site.brand_name, url: site.website_url },
    publisher: { "@type": "Organization", name: site.brand_name, sameAs: sameAs() },
  };
  return `${head({
    lang: langId,
    title: ui.hubTitle,
    description: ui.hubDescription,
    canonical,
    hreflang: hreflangHub(),
    robots,
    jsonLd,
  })}
<body class="guide-body" data-guide-page="hub">
${header(langId, ui, (item) => `/guide/${item.id}/`)}
<main id="main" class="guide-wrap">
  <section class="guide-hero">
    <p class="eyebrow">${esc(site.brand_name)}</p>
    <h1>${esc(ui.hubName)}</h1>
    <p class="lead">${esc(ui.hubLead)}</p>
    <p>${esc(ui.updated)} ${esc(site.hub_updated_at)}</p>
    <p class="notice">${esc(ui.nonGovernment)}</p>
  </section>
  <section class="guide-section">
    <label class="guide-search" for="guide-search">${esc(ui.searchLabel)}
      <input id="guide-search" type="search" placeholder="${esc(ui.searchPlaceholder)}" autocomplete="off">
    </label>
    <p id="search-empty" class="empty-hub" hidden>${esc(ui.searchEmpty)}</p>
  </section>
  ${chips ? `<section class="guide-section"><h2>${esc(ui.categoriesTitle)}</h2><div class="chip-row">${chips}</div></section>` : ""}
  <section class="guide-section">
    <h2>${esc(ui.latestTitle)}</h2>
    ${langArticles.length ? `<ul class="article-list">${latest}</ul><div class="article-list">${cards}</div>` : `<p class="empty-hub">${esc(ui.noArticles)}</p>`}
  </section>
  <section class="guide-section">
    <h2>${esc(ui.popularTitle)}</h2>
    <p class="empty-hub">${esc(ui.popularEmpty)}</p>
  </section>
  ${productHtml ? `<section class="guide-section"><h2>${esc(ui.productsTitle)}</h2>${productHtml}</section>` : ""}
  ${serviceBlock(langId, null)}
  <section class="guide-section">
    <h2>${esc(ui.lineTitle)}</h2>
    <p>${esc(ui.lineLead)}</p>
    <p><a class="button button-line" href="${esc(hubLineUrl())}" data-line-click="hub" target="_blank" rel="noopener noreferrer">LINE</a></p>
    <p><a href="/${langId}/">${esc(ui.backHome)}</a></p>
  </section>
</main>
${footer(langId, ui)}
${configScript(langId, {})}
</body>
</html>
`;
}

function privacyPage(langId) {
  const ui = uiAll[langId];
  const copy = privacyAll[langId];
  const canonical = `${site.website_url}/privacy/${langId}/`;
  const sections = copy.sections
    .map((section) => `<section class="guide-section"><h2>${esc(section.h2)}</h2><p>${esc(section.p)}</p></section>`)
    .join("");
  return `${head({
    lang: langId,
    title: copy.title,
    description: copy.description,
    canonical,
    hreflang: hreflangPrivacy(),
    robots: site.hub_review_enabled === true ? "" : "noindex,nofollow",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: copy.h1,
      url: canonical,
    },
  })}
<body class="guide-body" data-guide-page="privacy">
${header(langId, ui, (item) => `/privacy/${item.id}/`)}
<main id="main" class="guide-wrap">
  <h1>${esc(copy.h1)}</h1>
  <p>${esc(ui.updated)} ${esc(copy.updated)}</p>
  <p class="notice">${esc(ui.nonGovernment)}</p>
  ${sections}
</main>
${footer(langId, ui)}
${configScript(langId, {})}
</body>
</html>
`;
}

function write(path, html) {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), html);
}

function buildPublic() {
  const articles = builtArticles(articlesFile.articles);
  const listed = listedArticles(articlesFile.articles);
  const products = productsFile.products || [];
  const index = {
    generated_at: site.hub_updated_at,
    articles: listed.map((article) => ({
      article_id: article.article_id,
      category: article.category,
      language: siteLang(article.language),
      title: article.title,
      slug: article.slug,
      description: article.description,
      keywords: article.keywords || [],
      updated_at: article.updated_at,
      url: `/guide/${article.slug}/${siteLang(article.language)}/`,
    })),
  };
  writeFileSync(join(root, "data/guide-index.json"), `${JSON.stringify(index, null, 2)}\n`);

  write(
    "guide/index.html",
    chooserPage({
      title: `${uiAll.zh.hubName}｜${site.brand_name}`,
      lead: uiAll.zh.chooseLead,
      canonical: `${site.website_url}/guide/`,
      hreflang: hreflangHub(),
      robots: listed.length && (site.hub_nav_enabled || site.hub_review_enabled) ? "" : "noindex,nofollow",
      links: catalog.langs.map((lang) => ({
        href: `/guide/${lang.id}/`,
        html: lang.html,
        flag: lang.flag,
        label: `${uiAll[lang.id].hubName} · ${lang.native}`,
      })),
    }),
  );

  for (const lang of catalog.langs) {
    write(`guide/${lang.id}/index.html`, hubPage(lang.id, listed, products));
  }

  write(
    "privacy/index.html",
    chooserPage({
      title: privacyAll.zh.h1,
      lead: uiAll.zh.chooseLead,
      canonical: `${site.website_url}/privacy/`,
      hreflang: hreflangPrivacy(),
      links: catalog.langs.map((lang) => ({
        href: `/privacy/${lang.id}/`,
        html: lang.html,
        flag: lang.flag,
        label: lang.native,
      })),
    }),
  );
  for (const lang of catalog.langs) {
    write(`privacy/${lang.id}/index.html`, privacyPage(lang.id));
  }

  const slugs = [...new Set(articles.map((article) => article.slug))];
  for (const slug of slugs) {
    const group = articles.filter((article) => article.slug === slug);
    const langs = articleLanguages(slug, group);
    write(
      `guide/${slug}/index.html`,
      chooserPage({
        title: `${group[0].title}｜${site.brand_name}`,
        lead: uiAll.zh.chooseLead,
        canonical: `${site.website_url}/guide/${slug}/`,
        hreflang: hreflangArticle(slug, langs),
        robots: group.every((article) => articlePublic(article)) ? "" : "noindex,nofollow",
        links: langs.map((id) => {
          const lang = langMeta(id);
          return { href: `/guide/${slug}/${id}/`, html: lang.html, flag: lang.flag, label: lang.native };
        }),
      }),
    );
    for (const article of group) {
        write(
        `guide/${article.slug}/${siteLang(article.language)}/index.html`,
        articlePage(article, articles, products, articlePublic(article) ? "" : "noindex,nofollow"),
      );
    }
    if (slug === "ezway") {
      for (const langId of ["th", "en", "id"]) {
        if (!langs.includes(langId)) write(`guide/ezway/${langId}/index.html`, pendingTranslationPage(langId));
      }
    }
  }
}

function buildPreview() {
  const dir = join(root, "guide/_preview");
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  const articles = previewArticles();
  const products = [...(productsFile.products || []), ...(previewFixture.products || [])];
  mkdirSync(join(dir, "zh"), { recursive: true });
  writeFileSync(join(dir, "zh/index.html"), hubPage("zh", articles, products).replaceAll('content="noindex,nofollow"', 'content="noindex,nofollow"'));
  for (const article of articles) {
    const lang = siteLang(article.language);
    mkdirSync(join(dir, article.slug, lang), { recursive: true });
    writeFileSync(
      join(dir, article.slug, lang, "index.html"),
      articlePage(article, articles, products, "noindex,nofollow"),
    );
  }
}

export function sitemapExtra() {
  const articles = listedArticles(articlesFile.articles);
  const urls = [
    `${site.website_url}/privacy/`,
    ...catalog.langs.map((lang) => `${site.website_url}/privacy/${lang.id}/`),
  ];
  if (articles.length && (site.hub_nav_enabled || site.hub_review_enabled)) {
    urls.push(`${site.website_url}/guide/`);
    const langs = [...new Set(articles.map((article) => siteLang(article.language)))];
    for (const lang of langs) urls.push(`${site.website_url}/guide/${lang}/`);
    for (const article of articles) {
      urls.push(`${site.website_url}/guide/${article.slug}/${siteLang(article.language)}/`);
    }
  }
  return [...new Set(urls)];
}

export function hubNavVisible() {
  return listedArticles(articlesFile.articles).length > 0 && (site.hub_nav_enabled === true || site.hub_review_enabled === true);
}

const isMain = process.argv[1] && process.argv[1].endsWith("build-guide.mjs");
if (isMain) {
  if (preview) buildPreview();
  else buildPublic();
  console.log(preview ? "Built local preview pages under guide/_preview/." : "Built guide hub, privacy pages, and published articles.");
}
