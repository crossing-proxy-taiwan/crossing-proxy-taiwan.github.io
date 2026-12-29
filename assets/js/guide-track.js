(function () {
  const seen = new Set();
  const configNode = document.getElementById("guide-config");
  const config = configNode ? JSON.parse(configNode.textContent) : {};
  const measurementId = typeof config.ga4MeasurementId === "string" ? config.ga4MeasurementId.trim() : "";
  const allowedId = /^G-[A-Z0-9]+$/.test(measurementId);

  function utm() {
    const params = new URL(location.href).searchParams;
    const out = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach((key) => {
      const value = params.get(key);
      if (value && /^[A-Za-z0-9._~-]{1,64}$/.test(value) && !/\d{6,}/.test(value)) out[key] = value;
    });
    return out;
  }

  function clean(value) {
    if (value == null) return "";
    const text = String(value).slice(0, 80);
    if (/\d{6,}/.test(text)) return "";
    return text;
  }

  function ensureGtag() {
    if (!allowedId) return false;
    if (typeof window.gtag === "function") return true;
    if (document.querySelector("script[data-ga4]")) return typeof window.gtag === "function";
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", measurementId, { send_page_view: false, anonymize_ip: true });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(measurementId);
    script.dataset.ga4 = measurementId;
    document.head.appendChild(script);
    return true;
  }

  function track(name, detail) {
    if (!allowedId) return;
    const payload = {
      article_id: clean(detail && detail.article_id),
      language: clean(detail && detail.language) || clean(config.language),
      product_id: clean(detail && detail.product_id),
      service_id: clean(detail && detail.service_id),
      source: clean(detail && detail.source),
      placement: clean(detail && detail.placement),
      campaign: clean((detail && detail.campaign) || utm().utm_campaign),
    };
    const key = [name, payload.article_id, payload.language, payload.product_id, payload.service_id, payload.placement].join("|");
    if (seen.has(key) && name !== "faq_open" && name !== "language_switch") return;
    seen.add(key);
    if (!ensureGtag()) return;
    window.gtag("event", name, payload);
  }

  window.cpGuideTrack = track;

  if (!allowedId) return;
  const page = document.body.dataset.guidePage;
  if (page === "hub") track("guide_view", { placement: "hub" });
  if (page === "article") track("article_view", { article_id: document.body.dataset.articleId, placement: "article" });
})();
