const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("async function renderNotifications(box)");
const end = html.indexOf("async function renderJamendoMusic", start);
assert.ok(start >= 0 && end > start, "Notification renderer boundaries must exist");
const renderer = html.slice(start, end);

const requiredColumns = [
  "id", "actor_id", "is_read", "content", "created_at", "type",
  "target_page_id", "target_external_news_id", "target_post_id", "target_comment_id"
];
const query = renderer.match(/db\\.from\\("notifications"\\)\\.select\\("([^"]+)"\\)/);
assert.ok(query, "Notifications query must use an explicit column projection");
assert.deepEqual(query[1].split(","), requiredColumns, "Notification projection must include exactly the fields used by the renderer");
assert.doesNotMatch(renderer, /db\\.from\\("notifications"\\)\\.select\\("\*"\\)/, "Do not fetch every notification column");
assert.match(renderer, /\\.eq\\("user_id",currentUser\\.id\\)/, "Notification reads must remain scoped to the signed-in user");
assert.match(renderer, /\\.order\\("created_at",\\{ascending:false\\}\\)\\.limit\\(500\\)/, "Keep existing newest-first history behavior");
assert.match(renderer, /db\\.from\\("profiles"\\)\\.select\\("id,display_name,avatar_url"\\)/, "Profile lookup must remain column-limited");
console.log("NEXORA notification query projection tests passed");
