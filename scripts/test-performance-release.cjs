const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const sw = fs.readFileSync("sw.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");

new vm.Script(sw, { filename: "sw.js" });
assert.doesNotMatch(sw, /\?\./, "No optional chaining in service worker");
assert.doesNotMatch(sw, /\?\?/, "No nullish coalescing in service worker");
assert.doesNotMatch(sw, /=>/, "No arrow functions in service worker");
assert.doesNotMatch(sw, /\b(?:const|let)\b/, "Service worker remains ES5-style");
assert.match(sw, /var CACHE_NAME\s*=\s*["']nexora-v\d+["']/);
assert.match(sw, /event\.waitUntil\(update\.then/);
assert.match(sw, /event\.respondWith\(caches\.match/);

const appFilesMatch = sw.match(/var APP_FILES\s*=\s*\[([^\]]+)\]/);
assert.ok(appFilesMatch, "App-shell precache list exists");
const appFiles = [...appFilesMatch[1].matchAll(/["']([^"']+)["']/g)].map(match => match[1]);
assert.ok(appFiles.length > 0, "App-shell precache list is not empty");
for (const file of appFiles) {
  const localPath = file === "./" ? "index.html" : file.replace(/^\.\//, "");
  assert.ok(fs.existsSync(localPath), "Missing precached app-shell file: " + file);
}

assert.match(html, /<link rel="preconnect" href="https:\/\/cdn\.jsdelivr\.net"/);
assert.match(html, /<link rel="preconnect" href="https:\/\/axobukkkzamsejlemzhn\.supabase\.co"/);

console.log("PASS: service worker parses and remains ES5-style");
console.log("PASS: cache lifecycle and refresh handlers are present");
console.log("PASS: all " + appFiles.length + " app-shell entries exist");
console.log("PASS: CDN and Supabase preconnect hints exist");
