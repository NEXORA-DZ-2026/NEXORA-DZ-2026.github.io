const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf('async function loadPagesList(term=""){');
const end = html.indexOf("\nasync function openPublicPage", start + 30);
assert.ok(start >= 0 && end > start, "Page list function boundaries must exist");
const handler = html.slice(start, end);

assert.ok(handler.includes('select("id,name,username,category,avatar_url,description,created_at")'), "Page lists must use the reviewed card projection");
assert.ok(handler.includes('.eq("is_public",true).order("created_at",{ascending:false}).limit(60)'), "Public page visibility, ordering and limit must remain");
assert.ok(handler.includes('.eq("owner_id",currentUser.id).order("created_at",{ascending:false}).limit(60)'), "Owned page scope, ordering and limit must remain");
assert.ok(handler.includes("for(let offset=0;offset<pages.length;offset+=8)"), "Follower count requests must use bounded batches of eight");
assert.ok(handler.includes("Promise.all(batch.map(p=>db.from("), "Follower count requests within each batch must run concurrently");
assert.ok(handler.includes("pageCardMarkup(pages[i],countResult?.error?0:countResult?.count||0)"), "Follower counts and graceful error fallback must remain wired");
assert.ok(handler.includes('renderPages(pubBox,pub,"لا توجد صفحات عامة مطابقة.")'), "Public page list renderer must remain");
assert.ok(handler.includes('renderPages(mineBox,mine,"لم تنشئ أي صفحة بعد.")'), "Owned page list renderer must remain");
assert.ok(handler.includes('document.querySelectorAll("[data-open-page]")'), "Page detail navigation handlers must remain wired");

console.log("NEXORA page list batching tests passed");
