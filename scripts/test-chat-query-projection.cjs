const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("async function loadNexoraConversations()");
const nextAsync = html.indexOf("\\nasync function ", start + 30);\nconst nextFunction = html.indexOf("\\nfunction ", start + 30);\nconst end = [nextAsync, nextFunction].filter((value) => value > start).sort((a, b) => a - b)[0] ?? -1;
assert.ok(start >= 0 && end > start, "Conversation list function boundaries must exist");
const handler = html.slice(start, end);

const conversationQuery = handler.match(/db\\.from\\("conversations"\\)\\.select\\("([^"]+)"\\)\\.in\\("id",ids\\)\\.order\\("created_at",\\{ascending:false\\}\\)/);
assert.ok(conversationQuery, "Conversation list query must retain its ID filter and newest-first order");
assert.deepEqual(conversationQuery[1].split(","), ["id", "title", "is_group", "created_at"], "Conversation list must fetch only fields consumed by its list renderer");
assert.match(handler, /conv\\.id/, "Conversation opening must retain conversation ID");
assert.match(handler, /conv\\.title/, "Conversation list must retain title");
assert.match(handler, /conv\\.is_group/, "Conversation list must retain group indicator");
assert.match(handler, /conv\\.created_at/, "Conversation list must retain creation timestamp");
assert.ok(handler.includes('db.from("nexora_chat_messages_safe").select("id,conversation_id,is_own,sender_label,content,created_at")'), "Latest-message preview must retain the reviewed safe view projection");
assert.match(handler, /openNexoraConversation\\(conv\\.id,label\\)/, "Conversation row must still open the selected conversation");

console.log("NEXORA conversation query projection tests passed");
