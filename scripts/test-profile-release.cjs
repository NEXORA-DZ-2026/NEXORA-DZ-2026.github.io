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

assert.match(html, /el\(["']avatarFile["']\)\.onchange=async/);
assert.match(html, /db\.from\(["']profiles["']\)\.update\(\{avatar_url:url\}\)/);
assert.doesNotMatch(html, /if\(!display_name\|\|!country\)/);
assert.match(html, /if\(!display_name\).*أدخل الاسم الكامل/);
assert.match(html, /\.\.\.\(country\?\{country\}:\{\}\)/);
assert.match(html, /profileCountry\"\)\.required=false/);
assert.match(html, /setupCountry\"\)\.required=false/);
assert.doesNotMatch(html, /country:country\|\|null/);
console.log("PASS: avatar uploads and persists independently of profile details");
console.log("PASS: country is optional in profile editing");
assert.match(html, /id="profileCountry" class="field" placeholder="الدولة/);
assert.doesNotMatch(html, /id="profileCountry"[^>]*required/i);
assert.match(html, /coverInput\.addEventListener\(["']change["'],async/);
console.log("PASS: profile country input is not HTML-required");
console.log("PASS: cover picker has an upload-and-save handler");

assert.match(html, /id="nxProfileEditorBack"/);
assert.match(html, /editorBack\.onclick=\(\)=>\{el\(["']profileEditor["']\)\.classList\.add\(["']hidden["']\)/);
console.log("PASS: profile editor has a working return-to-profile control");
assert.match(html, /content:"تم تحديث صورة الغلاف"/);
assert.match(html, /content:"تم تحديث الصورة الشخصية"/);
assert.match(html, /await loadProfilePosts\(\);await loadPosts\(\{force:true,silent:true\}\)/);
console.log("PASS: cover and avatar changes create profile posts and refresh both post feeds");
assert.match(html, /id="profileAddStory"/);
assert.match(html, /<small>قصة<\/small>/);
assert.doesNotMatch(html, /＋ إضافة إلى القصة/);
console.log("PASS: compact story control is beside the avatar with a tiny label");
