(function () {
  const configNode = document.getElementById("go-config");
  if (!configNode) return;
  const config = JSON.parse(configNode.textContent);
  const track = typeof window.cpGuideTrack === "function" ? window.cpGuideTrack : function () {};
  const target = typeof config.affiliateUrl === "string" ? config.affiliateUrl : "";
  if (!config.redirect || !target) return;

  const params = new URL(location.href).searchParams;
  const source = params.get("utm_source") || "";
  track("affiliate_click", {
    product_id: config.productId || "",
    placement: "go-page",
    source: source,
    campaign: params.get("utm_campaign") || "",
  });

  const button = document.getElementById("go-manual");
  if (button) button.setAttribute("href", target);

  window.setTimeout(() => {
    location.replace(target);
  }, 1200);
})();
