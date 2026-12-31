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

  function payloadFor(detail) {
    const tags = utm();
    return {
      article_id: clean(detail && detail.article_id) || clean(document.body.dataset.articleId),
      language: clean(detail && detail.language) || clean(config.language),
      product_id: clean(detail && detail.product_id),
      service_id: clean(detail && detail.service_id),
      source: clean((detail && detail.source) || tags.utm_source),
      placement: clean(detail && detail.placement),
      campaign: clean((detail && detail.campaign) || tags.utm_campaign),
    };
  }

  function sendGoatCounter(name, payload) {
    const path = [name, payload.language, payload.article_id, payload.product_id, payload.placement, payload.source || "direct"]
      .filter(Boolean)
      .join(":");
    const event = { path, title: path, event: true };
    if (window.goatcounter && typeof window.goatcounter.count === "function") {
      window.goatcounter.count(event);
      return;
    }
    window.__cpGuideEvents = window.__cpGuideEvents || [];
    if (window.__cpGuideEvents.length < 20) window.__cpGuideEvents.push(event);
  }

  function safeUtm(value) {
    return typeof value === "string" && /^[A-Za-z0-9._~-]{1,64}$/.test(value) && !/\d{6,}/.test(value);
  }

  function sanitizeGuideSearch() {
    const current = new URL(location.href);
    const keep = new URLSearchParams();
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"].forEach((key) => {
      const value = current.searchParams.get(key);
      if (safeUtm(value)) keep.set(key, value);
    });
    const search = keep.toString();
    const next = `${current.pathname}${search ? `?${search}` : ""}${current.hash}`;
    if (`${current.pathname}${current.search}${current.hash}` !== next) {
      history.replaceState(null, "", next);
    }
  }

  function loadGoatCounter() {
    fetch("/data/analytics.json")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const site = data && typeof data.site === "string" ? data.site.trim() : "";
        if (!data || data.provider !== "goatcounter" || !/^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(site)) return;
        if (document.querySelector("script[data-goatcounter]")) return;
        sanitizeGuideSearch();
        const script = document.createElement("script");
        script.async = true;
        script.src = "https://gc.zgo.at/count.js";
        script.dataset.goatcounter = `https://${site}.goatcounter.com/count`;
        script.addEventListener("load", () => {
          if (!window.goatcounter || typeof window.goatcounter.count !== "function") return;
          const queued = window.__cpGuideEvents || [];
          window.__cpGuideEvents = [];
          queued.forEach((event) => window.goatcounter.count(event));
        });
        document.body.appendChild(script);
      })
      .catch(() => {});
  }

  function track(name, detail) {
    const payload = payloadFor(detail);
    const key = [name, payload.article_id, payload.language, payload.product_id, payload.service_id, payload.placement].join("|");
    if (seen.has(key) && name !== "faq_open" && name !== "language_switch") return;
    seen.add(key);
    sendGoatCounter(name, payload);
    if (!allowedId || !ensureGtag()) return;
    window.gtag("event", name, payload);
  }

  window.cpGuideTrack = track;
  loadGoatCounter();

  const page = document.body.dataset.guidePage;
  if (page === "hub") track("guide_view", { placement: "hub" });
  if (page === "article") track("article_view", { article_id: document.body.dataset.articleId, placement: "article" });
})();
