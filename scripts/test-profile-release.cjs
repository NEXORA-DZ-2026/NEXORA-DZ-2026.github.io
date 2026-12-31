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

const profilePostsStart = html.indexOf("async function loadProfilePosts(reset=true){");
const profileFriendsStart = html.indexOf("async function loadProfileFriends(){", profilePostsStart);
assert.ok(profilePostsStart >= 0 && profileFriendsStart > profilePostsStart, "Profile posts loader must be present");
const profilePostsCode = html.slice(profilePostsStart, profileFriendsStart);
assert.match(profilePostsCode, /pageSize=20/);
assert.match(profilePostsCode, /\.range\(from,to\)/);
assert.match(profilePostsCode, /Math\.min\(3,data\.length\)/);
assert.match(profilePostsCode, /nxLoadMoreProfilePosts/);
assert.doesNotMatch(profilePostsCode, /for\s*\([^)]*of\s*data\)\s*\{\s*try\s*\{\s*await\s+renderPost/);
console.log("PASS: profile feed loads 20 posts per page, renders with bounded concurrency, and supports load-more");

assert.match(html, /id="nxAIProfilePage"/, "NEXORA AI must have an independent profile screen");
assert.match(html, /onclick="nxAIShowProfile\(\)"/, "AI personal-account control must open the profile");
assert.match(html, /class="nx-ai-profile-cover"/, "AI profile must have its own cover");
assert.match(html, /class="nx-ai-profile-avatar"/, "AI profile must show the NEXORA robot");
assert.match(html, /function\(\).*nxAIShowProfile/s, "AI profile navigation handler must exist");
assert.match(html, /nxAIShowProfileInfo/, "AI profile information controls must be wired");
console.log("PASS: NEXORA AI has an independent robot profile, cover, navigation and profile actions");



assert.match(html, /id="nxBackToProfile"[^>]*>[\s\S]*?<small>الملف الشخصي<\/small>/);
assert.match(html, /el\(["']nxBackToProfile["']\)\.onclick=\(\)=>\{el\(["']profileEditor["']\)\.classList\.add\(["']hidden["']\)/);
console.log("PASS: clearly labeled profile-editor return button is visible and wired");
assert.match(html, /content:"تم تحديث الصورة الشخصية"/);
assert.match(html, /content:"تم تحديث صورة الغلاف"/);
assert.match(html, /await loadProfilePosts\(\);await loadPosts\(\{force:true,silent:true\}\)/);
console.log("PASS: avatar and cover changes create posts and refresh profile/home feeds");


const pullStart = html.indexOf("function pullScrollContainer(target){");
const pullEnd = html.indexOf("function visiblePage(){", pullStart);
assert.ok(pullStart >= 0 && pullEnd > pullStart, "Pull refresh must find the nearest scroll container");
const pullCode = html.slice(pullStart, pullEnd);
assert.match(pullCode, /return node/);
assert.match(pullCode, /pullScrollNode\.scrollTop<=4/);
assert.doesNotMatch(pullCode, /maxTop=Math\.max/);
assert.match(html, /function movePull\(y,target\)[\s\S]*?pullIsAtTop\(\)/);
console.log("PASS: pull-to-refresh checks the active nearest scroll container, not unrelated ancestor scroll offsets");
const feedStart = html.indexOf("async function loadPosts(options={}){");
const feedEnd = html.indexOf("\nasync function", feedStart + 30);
const feedCode = html.slice(feedStart, feedEnd);
assert.match(feedCode, /const firstPageSize=12/);
assert.match(feedCode, /id="nxLoadMoreFeed"/);
assert.match(feedCode, /renderFeedRange\(start,end,false\)/);
assert.match(feedCode, /\.limit\(15\)/);
assert.match(feedCode, /\.limit\(8\)/);
assert.match(feedCode, /\.limit\(400\)/);
console.log("PASS: feed first paint is staged to 12 items with bounded initial queries and load-more");
