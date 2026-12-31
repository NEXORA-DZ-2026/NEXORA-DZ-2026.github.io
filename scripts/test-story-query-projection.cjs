const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const expected = "id,user_id,media_urls,media_url,media_type,audio_path,caption,content,media_transform,caption_position,created_at,expires_at";
const globalQuery = 'db.from("stories").select("' + expected + '").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(100)';
const pageQuery = 'db.from("stories").select("' + expected + '").eq("user_id",p.linked_profile_id).gt("expires_at",new Date().toISOString()).order("created_at",{ascending:true}).limit(50)';
assert.ok(html.includes(globalQuery), "Home story query must use the reviewed viewer projection and preserve expiry/order/limit");
assert.ok(html.includes(pageQuery), "Linked page story query must use the reviewed viewer projection and preserve owner/expiry/order/limit");

const viewerStart = html.indexOf("async function renderStoryAt(stories,uid,storyOwnerName=");
const viewerEnd = html.indexOf("\nasync function ", viewerStart + 30);
assert.ok(viewerStart >= 0 && viewerEnd > viewerStart, "Story viewer function boundaries must exist");
const viewer = html.slice(viewerStart, viewerEnd);
for (const field of ["s.id", "s.media_urls", "s.media_url", "s.media_type", "s.audio_path", "s.caption", "s.content", "s.media_transform", "s.caption_position"]) {
  assert.ok(viewer.includes(field), "Story viewer must retain consumed field: " + field);
}
assert.ok(viewer.includes("deleteStory(s)"), "Story deletion action must remain available");
assert.ok(viewer.includes("showStoryInsights(s)"), "Story insights action must remain available");

console.log("NEXORA story query projection tests passed");
