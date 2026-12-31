const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const loadStart = html.indexOf("async function loadLocal()");
const loadEnd = html.indexOf("async function searchJamendo", loadStart + 20);
assert.ok(loadStart >= 0 && loadEnd > loadStart, "Local music loader boundaries must exist");
const loader = html.slice(loadStart, loadEnd);
assert.ok(loader.includes('db.from("music_library").select("id,title,artist,cover_url,audio_url,source_type,source_url,status,category,sort_order,created_at")'), "Local library must use the reviewed track card projection");
assert.ok(loader.includes('.eq("is_active",true).order("sort_order",{ascending:true}).order("created_at",{ascending:false}).limit(100)'), "Active filter, ordering and list limit must remain");

const cardStart = html.indexOf("function trackCard(track,local=false)");
const cardEnd = html.indexOf("async function loadLocal", cardStart + 20);
assert.ok(cardStart >= 0 && cardEnd > cardStart, "Track card renderer boundaries must exist");
const card = html.slice(cardStart, cardEnd);
for (const field of ["track.id", "track.title", "track.artist", "track.cover_url", "track.audio_url", "track.source_type", "track.source_url"]) {
  assert.ok(card.includes(field), "Track card must retain consumed field: " + field);
}

const chooserStart = html.indexOf("videoSource.onclick=async()=>");
const chooserEnd = html.indexOf("songSource.onclick=async()=>", chooserStart + 20);
assert.ok(chooserStart >= 0 && chooserEnd > chooserStart, "Music video source chooser boundaries must exist");
const chooser = html.slice(chooserStart, chooserEnd);
assert.ok(chooser.includes('db.from("posts").select("content,media_url").eq("media_type","video").order("created_at",{ascending:false}).limit(60)'), "Music source chooser must fetch only the video title and media URL");
assert.ok(chooser.includes("post.media_url") && chooser.includes("post.content"), "Music source chooser must retain fields used for selection");

console.log("NEXORA music library projection tests passed");
