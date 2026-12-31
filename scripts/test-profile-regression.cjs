const fs = require("node:fs");
const assert = require("node:assert/strict");
const html = fs.readFileSync("index.html", "utf8");

const loadStart = html.indexOf("async function loadProfile()");
const loadEnd = html.indexOf("async function loadStats()", loadStart);
assert.ok(loadStart >= 0 && loadEnd > loadStart, "Profile loader must remain identifiable");
const load = html.slice(loadStart, loadEnd);
const ownProfileQueryStart = load.indexOf('db.from("profiles").select("');
const ownProfileQueryEnd = load.indexOf(').eq("id",currentUser.id).maybeSingle()', ownProfileQueryStart);
assert.ok(ownProfileQueryStart >= 0 && ownProfileQueryEnd > ownProfileQueryStart,
  "Own profile must use an explicit user-scoped projection");
const ownProfileSelectStart = load.indexOf('.select("', ownProfileQueryStart) + 9;
const ownProfileColumns = load.slice(ownProfileSelectStart, load.indexOf('")', ownProfileSelectStart)).split(",");
for (const privateColumn of ["country", "profile_work_type", "profile_gender", "profile_birth_date", "profile_marital_status"]) {
  assert.ok(!ownProfileColumns.includes(privateColumn), "Private profile column must be retrieved only through the visibility-aware RPC: " + privateColumn);
}
assert.ok(ownProfileColumns.includes("profile_visibility"), "Own profile query must include persisted visibility settings");
assert.ok(ownProfileColumns.includes("cover_url"), "Own profile query must retrieve the persisted cover image URL");
for (const field of ["display_name", "username", "bio", "avatar_url", "country", "chat_avatar_shape", "profile_work_type", "profile_gender", "profile_birth_date", "profile_marital_status", "hide_friends", "hide_followers", "friend_requests_enabled", "message_privacy", "account_visibility"]) {
  assert.ok(load.includes("currentProfile." + field) || load.includes("currentProfile?." + field), "Profile loader must hydrate " + field);
}
assert.match(load, /currentUser\.id/, "Profile loader must use current user identity");
assert.match(load, /if\(error\)throw error/, "Profile loader must surface base profile query errors instead of silently rendering partial data");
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
assert.match(html, /db\.from\("profiles"\)\.update\(\{cover_url:url\}\)\.eq\("id",currentUser\.id\)\.select\("id,cover_url"\)\.maybeSingle\(\)/, "Cover image must persist to the authenticated profile row and verify the saved row");
assert.match(load, /currentProfile\.cover_url/, "Profile loader must restore the saved cover image");
assert.match(save, /db\.from\("profiles"\)\.upsert\(profile,\{onConflict:"id"\}\)/, "Profile save must upsert by authenticated profile id");
assert.match(save, /upsert\(profile,\{onConflict:"id"\}\)\.select\("id"\)\.maybeSingle\(\)/, "Profile save must verify the updated profile row was returned");
assert.match(save, /if\(!profileSaved\)throw new Error/, "Profile save must not report success without a confirmed profile row");
assert.match(save, /\.select\("id"\)\.maybeSingle\(\);if\(linked\.error\)pageSyncWarning=linked\.error\.message;else if\(!linked\.data\)/, "Linked page sync must verify that a matching page row was updated");
assert.match(save, /id:currentUser\.id/, "Profile writes must bind the row to the current user");
assert.match(save, /if\(currentProfile\.account_mode==="page"\)/, "Linked page profile synchronization must be retained");
assert.match(save, /cover_url:currentProfile\.cover_url\|\|null/, "Linked page sync must include the profile cover image");
assert.match(save, /\.eq\("linked_profile_id",currentUser\.id\)\.eq\("owner_id",currentUser\.id\)/,
  "Linked page synchronization must be scoped to the current owner");
assert.match(save, /let pageSyncWarning=""/, "Profile save must track linked-page synchronization separately from profile persistence");
assert.match(save, /تم حفظ الملف الشخصي، لكن تعذرت مزامنة الصفحة المرتبطة/, "A linked-page failure must not falsely report that the profile itself failed to save");
assert.match(save, /finally\{btn\.disabled=false\}/, "Profile save button must be re-enabled after success or failure");
assert.ok(!/if\(linked\.error\)throw linked\.error/.test(save), "Linked-page sync failure must not be reported as profile persistence failure");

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
assert.match(html, /db\.rpc\("nexora_profile_details",\{p_profile_id:currentUser\.id\}\)/,
  "Own private profile fields must be loaded through the visibility-aware RPC");
assert.match(html, /db\.rpc\("nexora_profile_details",\{p_profile_id:userId\}\)/,
  "Member profile details must be loaded through the visibility-aware RPC");
assert.match(html, /select\("id,display_name,username,bio,avatar_url,cover_url"\)\.eq\("id",userId\)/,
  "Member profile base query must exclude private profile detail columns");
assert.match(html, /const publicInfo=publicFields\.filter\(\(\[key,label,value\]\)=>value\)/,
  "Member profile must render only non-null fields returned by the visibility-aware RPC");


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

assert.match(html, /تم حفظ غلاف الملف الشخصي، لكن تعذرت مزامنته مع الصفحة المرتبطة/, "Cover save must distinguish profile persistence from linked-page sync failure");
assert.match(html, /\.eq\("owner_id",currentUser\.id\)\.select\("id"\)\.maybeSingle\(\)/, "Cover page synchronization must confirm a matching owner-bound page row");
assert.match(html, /if\(p\.cover_url\)\{const cover=document\.createElement\("img"\)/, "Public member profile must display the saved cover image");
console.log("NEXORA profile regression checks passed: authenticated profile scope, avatar and cover persistence, owner-bound writes, linked page sync, visibility preferences.");
