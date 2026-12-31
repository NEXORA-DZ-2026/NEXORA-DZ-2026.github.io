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

assert.ok(handler.includes('db.from("conversations").select("id,title,is_group").in("id",ids).order("created_at",{ascending:false})'), "Conversation list must use the reviewed projection and retain filtering/order");
assert.ok(handler.includes('.order("created_at",{ascending:false})'), "Conversation list must retain newest-first ordering");
for (const field of ["conv.id", "conv.title", "conv.is_group"]) {
  assert.ok(handler.includes(field), "Conversation list must retain consumed field: " + field);
}
assert.ok(handler.includes('db.from("nexora_chat_messages_safe").select("id,conversation_id,is_own,sender_label,content,created_at")'), "Latest-message preview must retain the reviewed safe view projection");
assert.ok(handler.includes("openNexoraConversation(conv.id,label)"), "Conversation row must still open the selected conversation");


assert.ok(handler.includes('db.from("conversation_members").select("conversation_id,user_id").in("conversation_id",directIds).neq("user_id",currentUser.id)'), "Direct conversation members must be fetched in one scoped query");
assert.ok(handler.includes('db.from("profiles").select("id,display_name,avatar_url").in("id",otherIds)'), "Conversation participant profiles must be fetched in one scoped query");
assert.ok(handler.includes("for(let offset=0;offset<otherIds.length;offset+=8)"), "Owner profile checks must use bounded batches");
assert.ok(handler.includes("Promise.all(batch.map(async userId=>"), "Owner profile checks within each batch must run concurrently");
assert.ok(handler.includes('db.rpc("nexora_is_delivery_owner_profile",{p_user_id:userId})'), "NEXORA profile identity check must remain");
assert.ok(handler.includes("ownerById.get(otherId)"), "NEXORA account label must remain applied");
assert.ok(handler.includes("nexoraGetChatNickname(conv.id)"), "User-defined conversation nicknames must remain applied");

console.log("NEXORA conversation query projection tests passed");
