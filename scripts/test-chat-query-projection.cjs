const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("async function loadNexoraConversations()");
const candidates = [
  html.indexOf("\nasync function ", start + 30),
  html.indexOf("\nfunction ", start + 30)
].filter((value) => value > start);
const end = candidates.length ? Math.min(...candidates) : -1;
assert.ok(start >= 0 && end > start, "Conversation list function boundaries must exist");
const handler = html.slice(start, end);

assert.ok(handler.includes('db.from("conversations").select("id,title,is_group,created_at").in("id",ids).order("created_at",{ascending:false})'), "Conversation list must use the reviewed projection and retain filtering/order");
assert.ok(handler.includes('.order("created_at",{ascending:false})'), "Conversation list must retain newest-first ordering");
for (const field of ["conv.id", "conv.title", "conv.is_group"]) {
  assert.ok(handler.includes(field), "Conversation list must retain consumed field: " + field);
}
assert.ok(handler.includes('db.from("nexora_chat_messages_safe").select("id,conversation_id,is_own,sender_label,content,created_at")'), "Latest-message preview must retain the reviewed safe view projection");
assert.ok(handler.includes("openNexoraConversation(conv.id,label)"), "Conversation row must still open the selected conversation");

console.log("NEXORA conversation query projection tests passed");
