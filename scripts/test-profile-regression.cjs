const fs = require("node:fs");
const assert = require("node:assert/strict");
const html = fs.readFileSync("index.html", "utf8");

const loadStart = html.indexOf("async function loadProfile()");
const loadEnd = html.indexOf("async function loadStats()", loadStart);
assert.ok(loadStart >= 0 && loadEnd > loadStart, "Profile loader must remain identifiable");
const load = html.slice(loadStart, loadEnd);
assert.ok(load.includes('db.from("profiles").select("id,display_name,username,bio,avatar_url,country,chat_avatar_shape,profile_work_type,profile_gender,profile_birth_date,profile_marital_status,hide_friends,hide_followers,friend_requests_enabled,message_privacy,account_visibility,account_mode,profile_visibility").eq("id",currentUser.id).maybeSingle()'),
  "Profile load must use the reviewed explicit column projection scoped to the authenticated user's own profile");
for (const field of ["display_name", "username", "bio", "avatar_url", "country", "chat_avatar_shape", "profile_work_type", "profile_gender", "profile_birth_date", "profile_marital_status", "hide_friends", "hide_followers", "friend_requests_enabled", "message_privacy", "account_visibility"]) {
  assert.ok(load.includes("currentProfile." + field) || load.includes("currentProfile?." + field), "Profile loader must hydrate " + field);
}
assert.match(load, /currentUser\.id/, "Profile loader must use current user identity");
assert.ok(load.includes("account_mode"), "Profile projection must include account mode");
assert.ok(load.indexOf("currentProfile=data||{}") < load.indexOf("nexoraSyncAccountMode()"),
  "Account mode must be synchronized only after the profile record is hydrated");

assert.ok(load.includes("nexoraSyncAccountMode()"), "Profile loader must apply account mode after hydrating currentProfile");

const saveStart = html.indexOf('el("saveProfileBtn").onclick=');
const saveEnd = html.indexOf('function loadProfileVisibilitySettings()', saveStart);
assert.ok(saveStart >= 0 && saveEnd > saveStart, "Profile save handler must remain identifiable");
const save = html.slice(saveStart, saveEnd);
assert.match(save, /if\(!display_name\|\|!country\)/, "Profile save must require display name and country");
assert.match(save, /uploadPublicFile\(selectedAvatarFile,"avatars"\)/, "Avatar upload must use the avatar storage path");
assert.match(save, /db\.from\("profiles"\)\.upsert\(profile,\{onConflict:"id"\}\)/, "Profile save must upsert by authenticated profile id");
assert.match(save, /id:currentUser\.id/, "Profile writes must bind the row to the current user");
assert.match(save, /if\(currentProfile\.account_mode==="page"\)/, "Linked page profile synchronization must be retained");
assert.match(save, /\.eq\("linked_profile_id",currentUser\.id\)\.eq\("owner_id",currentUser\.id\)/,
  "Linked page synchronization must be scoped to the current owner");

const visibilityStart = html.indexOf('el("saveProfileVisibilityBtn").onclick=');
const visibilityEnd = html.indexOf('el("changePasswordBtn").onclick=', visibilityStart);
assert.ok(visibilityStart >= 0 && visibilityEnd > visibilityStart, "Profile visibility handler must remain identifiable");
const visibility = html.slice(visibilityStart, visibilityEnd);
for (const field of ["country", "work_type", "gender", "birth_date", "marital_status"]) {
  assert.ok(visibility.includes(field + ":"), "Profile visibility preference must retain " + field);
}
assert.match(visibility, /db\.from\("profiles"\)\.update\(\{profile_visibility\}\)\.eq\("id",currentUser\.id\)\.select\("id,profile_visibility"\)\.maybeSingle\(\)/,
  "Visibility preferences must be persisted on the authenticated user's profile row");
assert.match(visibility, /if\(!data\)throw new Error/, "Visibility save must not report success when RLS updates zero rows");
assert.match(html, /function loadProfileVisibilitySettings\(\)\{const v=currentProfile\?\.profile_visibility\|\|\{\}/,
  "Visibility controls must hydrate from the profile row rather than editable auth metadata");
assert.match(html, /const visible=p\.profile_visibility\|\|\{\}/,
  "Public member profile must use persisted visibility preferences");
assert.match(html, /visible\[key\]===true&&value/,
  "Public member profile must render optional fields only when explicitly enabled");
assert.match(html, /select\("id,display_name,username,bio,avatar_url,country,profile_work_type,profile_gender,profile_birth_date,profile_marital_status,profile_visibility"\)/,
  "Member profile must retrieve the approved display fields and visibility flags");


const privacyStart = html.indexOf('el("savePrivacyBtn").onclick=');
const privacyEnd = html.indexOf('const pageNames=', privacyStart);
assert.ok(privacyStart >= 0 && privacyEnd > privacyStart, "Account privacy save handler must remain identifiable");
const privacy = html.slice(privacyStart, privacyEnd);
assert.match(privacy, /\["public","friends","private"\]/, "Account visibility options must be validated");
assert.match(privacy, /\["everyone","friends"\]/, "Message privacy options must be validated");
assert.match(privacy, /\.eq\("id",currentUser\.id\)\.select\("id"\)\.maybeSingle\(\)/,
  "Privacy update must verify that the authenticated user's profile row was actually updated");
assert.match(privacy, /if\(!data\)throw new Error/, "Privacy save must not report success when RLS updates zero rows");
assert.match(privacy, /finally\{btn\.disabled=false\}/, "Privacy save button must be re-enabled after success or failure");

console.log("NEXORA profile regression checks passed: authenticated profile scope, required fields, avatar path, owner-bound upsert, linked page sync, visibility preferences.");
