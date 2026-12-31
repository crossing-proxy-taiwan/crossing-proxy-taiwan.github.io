(function () {
  const configNode = document.getElementById("guide-config");
  if (!configNode) return;
  const config = JSON.parse(configNode.textContent);
  const track = typeof window.cpGuideTrack === "function" ? window.cpGuideTrack : function () {};

  const menuButton = document.querySelector(".fold-button");
  const header = document.querySelector(".top");
  if (menuButton && header) {
    menuButton.addEventListener("click", () => {
      const open = header.classList.toggle("menu-open");
      menuButton.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  const langRoot = document.querySelector(".lang");
  const langToggle = document.querySelector(".lang-toggle");
  const langMenu = document.getElementById("lang-menu");
  if (langRoot && langToggle && langMenu) {
    langToggle.addEventListener("click", () => {
      const open = langToggle.getAttribute("aria-expanded") !== "true";
      langToggle.setAttribute("aria-expanded", open ? "true" : "false");
      langMenu.hidden = !open;
    });
    document.addEventListener("click", (event) => {
      if (!langRoot.contains(event.target)) {
        langToggle.setAttribute("aria-expanded", "false");
        langMenu.hidden = true;
      }
    });
  }

  document.querySelectorAll("[data-lang-switch]").forEach((link) => {
    link.addEventListener("click", (event) => {
      track("language_switch", { language: link.getAttribute("hreflang") || "", placement: "lang-menu" });
      const hash = window.location.hash;
      if (!hash || !/^#[A-Za-z][\w:-]*$/.test(hash)) return;
      const onArticle = document.body.dataset.guidePage === "article";
      if (!onArticle) return;
      event.preventDefault();
      const targetUrl = new URL(link.href, window.location.origin);
      targetUrl.hash = hash;
      window.location.href = targetUrl.toString();
    });
  });

  document.querySelectorAll("[data-line-click]").forEach((link) => {
    link.addEventListener("click", () => {
      track("line_click", { placement: link.dataset.lineClick || "line", service_id: link.dataset.serviceId || "" });
    });
  });

  document.querySelectorAll("[data-service-booking]").forEach((link) => {
    link.addEventListener("click", () => {
      track("service_booking_click", { service_id: link.dataset.serviceBooking || "", placement: "service-block" });
    });
  });

  document.querySelectorAll("[data-affiliate]").forEach((link) => {
    link.addEventListener("click", () => {
      track("affiliate_click", {
        product_id: link.dataset.affiliate || "",
        article_id: document.body.dataset.articleId || "",
        placement: link.dataset.placement || "product-block",
      });
    });
  });

  document.querySelectorAll("[data-official-link]").forEach((link) => {
    link.addEventListener("click", () => {
      track("official_link_click", { placement: "sources", source: link.hostname || "" });
    });
  });

  document.querySelectorAll("[data-related-article]").forEach((link) => {
    link.addEventListener("click", () => {
      track("related_article_click", { article_id: link.dataset.relatedArticle || "", placement: "related" });
    });
  });

  document.querySelectorAll("details.faq").forEach((item) => {
    item.addEventListener("toggle", () => {
      if (item.open) track("faq_open", { article_id: document.body.dataset.articleId || "", placement: "faq" });
    });
  });

  const search = document.getElementById("guide-search");
  const cards = [...document.querySelectorAll("[data-article-card]")];
  const empty = document.getElementById("search-empty");
  const chips = [...document.querySelectorAll("[data-category-filter]")];
  let activeCategory = "";

  function applyFilter() {
    const query = (search && search.value ? search.value : "").trim().toLowerCase();
    let visible = 0;
    cards.forEach((card) => {
      const hay = (card.dataset.search || "").toLowerCase();
      const categoryOk = !activeCategory || card.dataset.category === activeCategory;
      const queryOk = !query || hay.includes(query);
      const show = categoryOk && queryOk;
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (empty) empty.hidden = visible !== 0 || cards.length === 0;
  }

  if (search) {
    search.addEventListener("input", () => {
      applyFilter();
      track("article_search", { placement: "hub-search", source: String(search.value || "").trim().length });
    });
  }
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeCategory = chip.dataset.categoryFilter === activeCategory ? "" : chip.dataset.categoryFilter;
      chips.forEach((item) => item.setAttribute("aria-pressed", item.dataset.categoryFilter === activeCategory ? "true" : "false"));
      applyFilter();
    });
  });

  const zoomButtons = [...document.querySelectorAll("[data-zoom-src]")];
  if (zoomButtons.length) {
    const lightbox = document.createElement("div");
    lightbox.className = "image-lightbox";
    lightbox.hidden = true;
    lightbox.innerHTML = `<button type="button" class="button button-quiet" data-zoom-close>${config.imageClose || "Close"}</button><img alt="">`;
    document.body.append(lightbox);
    const zoomImage = lightbox.querySelector("img");
    const closeZoom = () => {
      lightbox.hidden = true;
      zoomImage.removeAttribute("src");
    };
    zoomButtons.forEach((button) => {
      button.setAttribute("aria-label", config.imageZoom || button.querySelector("img")?.alt || "");
      button.addEventListener("click", () => {
        zoomImage.src = button.dataset.zoomSrc || "";
        zoomImage.alt = button.dataset.zoomAlt || "";
        lightbox.hidden = false;
      });
    });
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox || event.target.closest("[data-zoom-close]")) closeZoom();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !lightbox.hidden) closeZoom();
    });
  }

  const copyButton = document.getElementById("copy-booking");
  const copyField = document.getElementById("booking-message");
  const copyStatus = document.getElementById("copy-status");
  if (copyButton && copyField) {
    copyButton.addEventListener("click", async () => {
      let copied = false;
      try {
        await navigator.clipboard.writeText(copyField.value);
        copied = true;
      } catch (error) {
        copyField.focus();
        copyField.select();
        copied = document.execCommand("copy");
      }
      if (copyStatus) copyStatus.textContent = copied ? config.copied : config.copyFailed;
    });
  }

  const shareButton = document.getElementById("share-page");
  if (shareButton) {
    shareButton.addEventListener("click", async () => {
      track("share_click", { placement: "share", article_id: document.body.dataset.articleId || "" });
      const url = location.href.split("#")[0];
      try {
        if (navigator.share) await navigator.share({ title: document.title, url });
        else await navigator.clipboard.writeText(url);
      } catch (error) {
        /* Share cancel is not an error we surface. */
      }
    });
  }

  const end = document.getElementById("article-end");
  if (end && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        track("tutorial_complete", { article_id: document.body.dataset.articleId || "", placement: "article-end" });
        observer.disconnect();
      }
    });
    observer.observe(end);
  }
})();
