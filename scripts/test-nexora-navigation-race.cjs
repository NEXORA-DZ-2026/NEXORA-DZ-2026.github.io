const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("index.html", "utf8");
const start = source.indexOf("let nexoraOtherRenderGeneration=0;");
assert.notEqual(start, -1, "generation guard must be installed on showOther");
const end = source.indexOf("\n\nconst nxJobsEsc", start);
assert.ok(end > start, "showOther function boundary must be found");
const body = source.slice(start, end);
assert.match(body, /const nxRenderToken=\+\+nexoraOtherRenderGeneration/);
assert.ok((body.match(/nxRenderToken!==nexoraOtherRenderGeneration/g)||[]).length >= 7, "stale-render checks must cover asynchronous section branches");
assert.ok(body.includes("const geo=await nexoraCanOpenGeoService(p);if(nxRenderToken!==nexoraOtherRenderGeneration)return;"));
assert.ok(body.includes("if(nxRenderToken!==nexoraOtherRenderGeneration)return;\n if(postsResult.error)"));
assert.match(body, /if\(p==="notifications"\)\{await renderNotifications\(box\);if\(nxRenderToken!==nexoraOtherRenderGeneration\)return;return\}/);
assert.match(body, /const staging=document\.createElement\("div"\);await renderNexoraDelivery\(staging\);if\(nxRenderToken!==nexoraOtherRenderGeneration\)return;const target=el\("otherContent"\);target\.replaceChildren/);
assert.match(body, /const staging=document\.createElement\("div"\);await renderNexoraJobs\(staging\);if\(nxRenderToken!==nexoraOtherRenderGeneration\)return;box\.replaceChildren/);
assert.match(body, /const staging=document\.createElement\("div"\);await renderNotifications\(staging\);if\(nxRenderToken!==nexoraOtherRenderGeneration\)return;box\.replaceChildren/);
let generation=0, visible="home";
function begin(page){const token=++generation;visible=page;return token}
function finish(token,result){if(token!==generation)return false;visible=result;return true}
const first=begin("friends"), second=begin("notifications");
assert.equal(finish(second,"notifications-data"),true);
assert.equal(finish(first,"friends-data"),false);
assert.equal(visible,"notifications-data","older request must not overwrite the newer section");
console.log("NEXORA navigation race tests passed: generation increment, guarded async branches, stale response rejection.");
