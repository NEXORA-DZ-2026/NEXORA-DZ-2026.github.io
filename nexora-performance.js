/* NEXORA privacy-safe interaction and navigation timing. No user, content, or network payloads are recorded. */
(function (root) {
  "use strict";
  if (!root || root.NEXORA_PERFORMANCE) return;
  const samples = [];
  const LIMIT = 120;
  const allowedPages = new Set(["home","profile","privacy","settings","pages","taxi","delivery","jobs","messages","videos","friends","notifications","music","marketplace","ads","search","owner"]);
  function now() {
    return root.performance && typeof root.performance.now === "function" ? root.performance.now() : Date.now();
  }
  function frame(callback) {
    if (typeof root.requestAnimationFrame === "function") root.requestAnimationFrame(callback);
    else root.setTimeout(callback, 0);
  }
  function record(metric, duration, page) {
    if (!Number.isFinite(duration) || duration < 0) return;
    samples.push({ metric, duration_ms: Math.round(duration * 10) / 10, page: allowedPages.has(page) ? page : "other" });
    if (samples.length > LIMIT) samples.splice(0, samples.length - LIMIT);
  }
  function percentile(values, p) {
    if (!values.length) return null;
    const sorted = values.slice().sort((a,b)=>a-b);
    return Math.round(sorted[Math.min(sorted.length-1, Math.ceil(p*sorted.length)-1)] * 10) / 10;
  }
  function snapshot() {
    const metrics = {};
    for (const name of ["tap_to_next_paint","navigation_to_next_paint","navigation_handler_settle"]) {
      const values = samples.filter(x=>x.metric===name).map(x=>x.duration_ms);
      metrics[name] = { count: values.length, p50_ms: percentile(values,.5), p95_ms: percentile(values,.95), latest_ms: values.length ? values[values.length-1] : null };
    }
    return { sample_count: samples.length, capacity: LIMIT, metrics };
  }
  function pageFromTarget(target) {
    const button = target && target.closest ? target.closest("[data-page]") : null;
    const page = button && button.dataset ? button.dataset.page : "";
    return allowedPages.has(page) ? page : "other";
  }
  if (root.document && root.document.addEventListener) {
    root.document.addEventListener("click", function (event) {
      const target = event.target;
      if (!target || !target.closest || !target.closest("button,[role='button'],a")) return;
      const start = now(), page = pageFromTarget(target);
      frame(() => frame(() => record("tap_to_next_paint", now()-start, page)));
    }, true);
  }
  const originalNavigate = root.nexoraNavigate;
  if (typeof originalNavigate === "function" && !originalNavigate.__nxPerfWrapped) {
    const wrapped = function (page) {
      const started = now();
      const safePage = allowedPages.has(page) ? page : "other";
      frame(() => frame(() => record("navigation_to_next_paint", now()-started, safePage)));
      let result;
      try { result = originalNavigate.apply(this, arguments); }
      catch (error) { record("navigation_handler_settle", now()-started, safePage); throw error; }
      return Promise.resolve(result).then(
        value => { record("navigation_handler_settle", now()-started, safePage); return value; },
        error => { record("navigation_handler_settle", now()-started, safePage); throw error; }
      );
    };
    wrapped.__nxPerfWrapped = true;
    root.nexoraNavigate = wrapped;
  }
  root.NEXORA_PERFORMANCE = Object.freeze({ snapshot, clear: function(){ samples.length=0; } });
})(typeof window !== "undefined" ? window : null);
