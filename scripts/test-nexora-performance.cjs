const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("nexora-performance.js", "utf8");
let clock = 0;
const frames = [];
const listeners = {};
const document = { addEventListener(name, fn) { listeners[name] = fn; } };
const window = {
  document,
  performance: { now: () => clock },
  requestAnimationFrame(fn) { frames.push(fn); },
  nexoraNavigate(page) { return Promise.resolve("opened:" + page); },
};
vm.runInNewContext(source, { window, Promise, Number, Date, Math, Set, Object });
function flushFrames() { while (frames.length) frames.shift()(); }
(async () => {
  assert.ok(window.NEXORA_PERFORMANCE, "metrics API is installed");
  const target = { closest(selector) { return selector.includes("[data-page]") ? { dataset: { page: "delivery" } } : {}; } };
  listeners.click({ target });
  clock += 18; flushFrames();
  const nav = window.nexoraNavigate("delivery");
  clock += 42; flushFrames();
  assert.equal(await nav, "opened:delivery");
  const snap = window.NEXORA_PERFORMANCE.snapshot();
  assert.equal(snap.metrics.tap_to_next_paint.latest_ms, 18);
  assert.equal(snap.metrics.navigation_to_next_paint.latest_ms, 42);
  assert.equal(snap.metrics.navigation_handler_settle.latest_ms, 42);
  assert.equal(snap.sample_count, 3);
  window.NEXORA_PERFORMANCE.clear();
  assert.equal(window.NEXORA_PERFORMANCE.snapshot().sample_count, 0);
  console.log("NEXORA interaction metrics tests passed: tap paint, navigation paint, handler settle, bounded snapshot API, clear.");
})().catch(error => { console.error(error); process.exitCode = 1; });
