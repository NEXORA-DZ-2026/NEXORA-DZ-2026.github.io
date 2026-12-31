/* NEXORA deployment configuration.
 * Public values only. Never place service-role keys or private secrets here.
 * Keep this file same-origin so a domain/host migration needs no source rewrite.
 */
(function (root) {
  "use strict";
  const settings = Object.freeze({
    appName: "NEXORA",
    supabaseUrl: "https://axobukkkzamsejlemzhn.supabase.co",
    supabasePublishableKey: "sb_publishable_jUWlfOTgM22C-GUyQGXj5w_AKP7YKjS"
  });
  const trimSlash = value => String(value || "").replace(/\\/+$/, "");
  const backend = trimSlash(settings.supabaseUrl);
  root.NEXORA_CONFIG = Object.freeze({
    ...settings,
    functionsUrl: name => backend + "/functions/v1/" + encodeURIComponent(String(name)),
    storagePublicUrl: path => backend + "/storage/v1/object/public/" + String(path).replace(/^\\/+/, ""),
    canonicalUrl: () => root.location.origin + root.location.pathname.replace(/[^/]*$/, "")
  });

  // Search/social metadata follows the host serving this build.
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
