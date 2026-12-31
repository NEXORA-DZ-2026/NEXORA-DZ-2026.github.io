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
console.log("NEXORA music library projection tests passed");
