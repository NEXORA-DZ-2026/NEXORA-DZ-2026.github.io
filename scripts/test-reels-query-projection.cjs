const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const showStart = html.indexOf("async function showOther(p)");
const showEnd = html.indexOf("\nfunction ", showStart + 30);
assert.ok(showStart >= 0 && showEnd > showStart, "Section router boundaries must exist");
const router = html.slice(showStart, showEnd);
const query = 'db.from("posts").select("id,user_id,content,media_url,created_at").eq("media_type","video").order("created_at",{ascending:false}).limit(40)';
assert.ok(router.includes(query), "Reels feed must use only viewer-required post fields");
assert.ok(router.includes('db.from("nexora_external_videos").select("id,video_id,title,description,category,thumbnail_url,published_at")'), "External video card fields must remain available");
assert.ok(router.includes("new Date(x.created_at||0).getTime()"), "Internal videos must retain date ordering");
assert.ok(router.includes("openNexoraReelsViewer(videoItems,index)"), "Reels viewer navigation must remain wired");

const viewerStart = html.indexOf("async function openNexoraReelsViewer");
const viewerEnd = html.indexOf("\nasync function ", viewerStart + 30);
assert.ok(viewerStart >= 0 && viewerEnd > viewerStart, "Reels viewer boundaries must exist");
const viewer = html.slice(viewerStart, viewerEnd);
for (const field of ["item.id", "item.user_id", "item.content", "item.media_url"]) {
  assert.ok(viewer.includes(field), "Reels viewer must retain consumed post field: " + field);
}

console.log("NEXORA reels query projection tests passed");
