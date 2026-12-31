const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const source = fs.readFileSync("sw.js", "utf8");
const handlers = new Map();
const entries = new Map();
let fetchCount = 0;
let nextBody = "asset-v1";

const cache = {
  async match(request) { return entries.get(request.url) || null; },
  async put(request, response) { entries.set(request.url, response); },
};
const caches = {
  async open() { return cache; },
  async match(request) { return entries.get(request.url) || null; },
  async keys() { return ["nexora-v245"]; },
  async delete() { return true; },
};
const self = {
  location: { origin: "https://nexora.test" },
  addEventListener(name, callback) { handlers.set(name, callback); },
  skipWaiting: async () => {},
  clients: { claim: async () => {} },
};
async function fakeFetch() {
  fetchCount++;
  const body = nextBody;
  return { ok: true, type: "basic", body, clone() { return this; } };
}
vm.runInNewContext(source, { self, caches, fetch: fakeFetch, URL, Promise, console });

async function dispatch(url) {
  let responsePromise = null;
  const waits = [];
  handlers.get("fetch")({
    request: { method: "GET", url, mode: "cors" },
    respondWith(value) { responsePromise = Promise.resolve(value); },
    waitUntil(value) { waits.push(Promise.resolve(value)); },
  });
  return { responsePromise, waits };
}

(async () => {
  assert.ok(handlers.has("fetch"), "service worker fetch handler registered");

  const first = await dispatch("https://nexora.test/assets/app.js");
  assert.ok(first.responsePromise, "same-origin JS asset is intercepted");
  assert.equal((await first.responsePromise).body, "asset-v1");
  assert.equal(entries.size, 1, "first successful static fetch is cached");
  assert.equal(fetchCount, 1);

  nextBody = "asset-v2";
  const second = await dispatch("https://nexora.test/assets/app.js");
  assert.equal((await second.responsePromise).body, "asset-v1", "cached response is immediate");
  await Promise.all(second.waits);
  assert.equal(entries.get("https://nexora.test/assets/app.js").body, "asset-v2", "background refresh updates cache");

  const beforeApi = fetchCount;
  const api = await dispatch("https://nexora.test/rest/v1/posts");
  assert.equal(api.responsePromise, null, "database REST traffic bypasses service worker cache");
  assert.equal(fetchCount, beforeApi, "database traffic is not fetched by static cache handler");

  const crossOrigin = await dispatch("https://cdn.example.test/app.js");
  assert.equal(crossOrigin.responsePromise, null, "cross-origin assets bypass this cache");

  console.log("Service worker cache behavior passed: cache miss, warm hit, refresh, API bypass, cross-origin bypass.");
})().catch(error => { console.error(error); process.exitCode = 1; });
