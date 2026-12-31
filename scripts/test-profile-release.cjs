const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)];
assert.ok(scripts.length > 0, "HTML must contain script blocks");
for (const [index, match] of scripts.entries()) {
  const source = match[1].trim();
  if (!source) continue;
  new vm.Script(source, { filename: "index.html:inline-script-" + index });
}

function block(start, end) {
  const a = html.indexOf(start);
  assert.notEqual(a, -1, "missing block start: " + start);
  const b = html.indexOf(end, a + start.length);
  assert.notEqual(b, -1, "missing block end: " + end);
  return html.slice(a, b);
}

const load = block("async function loadProfile(){", "\nfunction loadProfileVisibilitySettings()");
assert.match(load, /from\("profiles"\)\.select\("id,display_name,username,bio,avatar_url,cover_url,chat_avatar_shape,hide_friends,hide_followers,friend_requests_enabled,message_privacy,account_visibility,account_mode,profile_visibility"\)/);
assert.match(load, /rpc\("nexora_profile_details"/);
assert.doesNotMatch(load, /select\("\*"\)/);
assert.match(load, /loadProfileVisibilitySettings\(\)/);
assert.match(load, /currentProfile\.cover_url/);

const cover = block('coverInput.addEventListener("change",async()=>{', "\nasync function loadProfile(){");
assert.match(cover, /from\("profiles"\)\.update\(\{cover_url:url\}\)/);
assert.match(cover, /\.select\("id,cover_url"\)\.maybeSingle\(\)/);
assert.match(cover, /finally\{/);
assert.doesNotMatch(cover, /auth\.updateUser\(\{data:\{cover_url:url\}\}\)/);

const member = block("async function openMemberProfile(userId){", "\nfunction ");
assert.match(member, /select\("id,display_name,username,bio,avatar_url,cover_url"\)/);
assert.match(member, /rpc\("nexora_profile_details"/);
assert.match(member, /profile_birth_date/);
assert.doesNotMatch(member, /from\("profiles"\)\.select\("\*"\)/);

const save = block('el("saveProfileBtn").onclick=async()=>{', '\nfunction loadProfileVisibilitySettings()');
assert.match(save, /\.upsert\(profile,\{onConflict:"id"\}\)\.select\("id"\)\.maybeSingle\(\)/);
assert.match(save, /if\(!profileSaved\)/);
assert.match(save, /finally\{btn\.disabled=false\}/);
assert.match(save, /pageSyncWarning/);

const visibility = block('el("saveProfileVisibilityBtn").onclick=async()=>{', '\nel("changePasswordBtn").onclick');
assert.match(visibility, /from\("profiles"\)\.update\(\{profile_visibility\}\)/);
assert.match(visibility, /\.select\("id,profile_visibility"\)\.maybeSingle\(\)/);

console.log("PASS: inline JavaScript syntax (" + scripts.length + " script blocks)");
console.log("PASS: profile projection and details RPC");
console.log("PASS: cover persistence and confirmation");
console.log("PASS: public member profile uses privacy RPC");
console.log("PASS: profile save confirmation and partial page-sync handling");
console.log("PASS: visibility preferences persist to profiles");
