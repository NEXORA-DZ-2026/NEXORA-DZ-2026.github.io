const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const loadStart = html.indexOf("async function loadPosts(options={})");
const loadEnd = html.indexOf("\nasync function openPostEditModal", loadStart);
assert.ok(loadStart >= 0 && loadEnd > loadStart, "Feed loader boundaries must exist");
const loader = html.slice(loadStart, loadEnd);

const expected = [
  "id", "user_id", "content", "media_url", "media_type", "media_urls",
  "created_at", "music_url", "music_title", "music_artist",
  "visibility", "download_permission", "share_permission"
];
const query = loader.match(/db\.from\("posts"\)\.select\("([^"]+)"\)\.order\("created_at"/);
assert.ok(query, "Feed posts query must use an explicit projection");
assert.deepEqual(query[1].split(","), expected, "Feed projection must match the reviewed post-card and owner-edit fields");
assert.doesNotMatch(loader, /db\.from\("posts"\)\.select\("\*"\)/, "Feed must not fetch every posts column");

const renderStart = html.indexOf("async function renderPost(post,list,isDetail=false)");
const renderEnd = html.indexOf("\nasync function ", renderStart + 20);
assert.ok(renderStart >= 0 && renderEnd > renderStart, "Post renderer boundaries must exist");
const renderer = html.slice(renderStart, renderEnd);
for (const field of ["id", "user_id", "content", "media_url", "media_type", "media_urls", "created_at", "music_url", "music_title", "music_artist"]) {
  assert.match(renderer, new RegExp("\\bpost\\." + field + "\\b"), "Post renderer must retain " + field);
}
assert.match(renderer, /openPostPermissionEditor\(post,"visibility"\)/, "Visibility editor must remain wired");
assert.match(renderer, /openPostPermissionEditor\(post,"download_permission"\)/, "Download permission editor must remain wired");
assert.match(renderer, /openPostPermissionEditor\(post,"share_permission"\)/, "Share permission editor must remain wired");
assert.match(renderer, /openPostEditModal\(post\)/, "Post edit flow must remain wired");

const profileLoaderStart = html.indexOf("async function loadProfilePosts()");
const profileLoaderEnd = html.indexOf("\\n", profileLoaderStart);
assert.ok(profileLoaderStart >= 0 && profileLoaderEnd > profileLoaderStart, "Own-profile post loader must exist");
const ownProfileLoader = html.slice(profileLoaderStart, profileLoaderEnd);
assert.match(ownProfileLoader, /db\\.from\\("posts"\\)\\.select\\("([^"]+)"\\)/, "Own-profile posts must use an explicit projection");
assert.equal(ownProfileLoader.match(/db\\.from\\("posts"\\)\\.select\\("([^"]+)"\\)/)[1], expected.join(","), "Own-profile projection must match reviewed post fields");
assert.match(ownProfileLoader, /renderPost\\(post,box\\)/, "Own-profile cards must still use the standard renderer");

const memberStart = html.indexOf("async function openMemberProfile(userId)");
const memberEnd = html.indexOf("\\nasync function setPostReaction", memberStart);
assert.ok(memberStart >= 0 && memberEnd > memberStart, "Member-profile loader boundaries must exist");
const memberLoader = html.slice(memberStart, memberEnd);
assert.match(memberLoader, /db\\.from\\("posts"\\)\\.select\\("([^"]+)"\\)/, "Member-profile posts must use an explicit projection");
assert.equal(memberLoader.match(/db\\.from\\("posts"\\)\\.select\\("([^"]+)"\\)/)[1], expected.join(","), "Member-profile projection must match reviewed post fields");
assert.match(memberLoader, /renderPost\\(item,list\\)/, "Member-profile cards must still use the standard renderer");

console.log("NEXORA feed query projection tests passed");
