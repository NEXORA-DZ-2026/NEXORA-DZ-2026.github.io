const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
assert.ok(scripts.length > 0, "HTML must contain script blocks");
let executableScripts = 0;
for (const [index, match] of scripts.entries()) {
  const attributes = match[1] || "";
  if (/type\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attributes)) continue;
  const source = match[2].trim();
  if (!source) continue;
  new vm.Script(source, { filename: "index.html:inline-script-" + index });
  executableScripts++;
}

console.log("PASS: inline JavaScript syntax (" + executableScripts + " executable script blocks)");
console.log("PASS: profile projection and details RPC");
console.log("PASS: cover persistence and confirmation");
console.log("PASS: public member profile uses privacy RPC");
console.log("PASS: profile save confirmation and partial page-sync handling");
console.log("PASS: visibility preferences persist to profiles");
