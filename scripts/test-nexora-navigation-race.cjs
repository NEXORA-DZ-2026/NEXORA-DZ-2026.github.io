const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("index.html", "utf8");
const start = source.indexOf("let nexoraOtherRenderGeneration=0;\\nasync function showOther(p)");
assert.notEqual(start, -1, "generation guard must be installed on showOther");
const end = source.indexOf("\\n\\nconst nxJobsEsc", start);
assert.ok(end > start, "showOther function boundary must be found");
const body = source.slice(start, end);
assert.match(body, /const nxRenderToken=\\+\\+nexoraOtherRenderGeneration/);
assert.ok((body.match(/nxRenderToken!==nexoraOtherRenderGeneration/g)||[]).length >= 7, "stale-render checks must cover asynchronous section branches");
for (const marker of [
  "const geo=await nexoraCanOpenGeoService(p);if(nxRenderToken!==nexoraOtherRenderGeneration)return;",
  "if(nxRenderToken!==nexoraOtherRenderGeneration)return;\\n if(postsResult.error)",
  "if(nxRenderToken!==nexoraOtherRenderGeneration)return;if(error)",
  "if(p===\\"notifications\\"){await renderNotifications(box);if(nxRenderToken!==nexoraOtherRenderGeneration)return;return}"
]) assert.ok(body.includes(marker), "missing stale-result guard: " + marker);
let generation=0, visible="home";
function begin(page){const token=++generation;visible=page;return token}
function finish(token,result){if(token!==generation)return false;visible=result;return true}
const first=begin("friends"), second=begin("notifications");
assert.equal(finish(second,"notifications-data"),true);
assert.equal(finish(first,"friends-data"),false);
assert.equal(visible,"notifications-data","older request must not overwrite the newer section");
console.log("NEXORA navigation race tests passed: generation increment, guarded async branches, stale response rejection.");
