/* NEXORA deployment configuration: public values only; never put private secrets here. */
(function (root) {
  "use strict";
  const settings = Object.freeze({
    appName: "NEXORA",
    supabaseUrl: "https://axobukkkzamsejlemzhn.supabase.co",
    supabasePublishableKey: "sb_publishable_jUWlfOTgM22C-GUyQGXj5w_AKP7YKjS"
  });
  const trimSlash = value => {
    let result = String(value || "");
    while (result.endsWith("/")) result = result.slice(0, -1);
    return result;
  };
  const backend = trimSlash(settings.supabaseUrl);
  root.NEXORA_CONFIG = Object.freeze({
    ...settings,
    functionsUrl: name => backend + "/functions/v1/" + encodeURIComponent(String(name)),
    storagePublicUrl: path => backend + "/storage/v1/object/public/" + String(path).split("/").filter(Boolean).join("/"),
    canonicalUrl: () => root.location.origin + root.location.pathname.slice(0, root.location.pathname.lastIndexOf("/") + 1)
  });
  const canonical = root.NEXORA_CONFIG.canonicalUrl();
  const set = (selector, attribute, value) => {
    const element = document.querySelector(selector);
    if (element) element.setAttribute(attribute, value);
  };
  set('link[rel="canonical"]', "href", canonical);
  set('meta[property="og:url"]', "content", canonical);
  set('meta[property="og:image"]', "content", root.location.origin + "/icon.svg");
  set('meta[name="twitter:image"]', "content", root.location.origin + "/icon.svg");
  const structured = document.querySelector('script[type="application/ld+json"]');
  if (structured) {
    try {
      const data = JSON.parse(structured.textContent || "{}");
      data.url = canonical;
      structured.textContent = JSON.stringify(data);
    } catch (_) { /* Metadata must never prevent app startup. */ }
  }
})(window);
