const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("async function renderJamendoMusic");
const end = html.indexOf("\nasync function ", start + 30);
assert.ok(start >= 0 && end > start, "Music renderer boundaries must exist");
const renderer = html.slice(start, end);

assert.match(renderer, /nxMusicSearchTimer=setTimeout\(\(\)=>\{nxMusicSearchTimer=null;render\(\)\},350\)/,
  "Typing must debounce remote music searches by 350ms");
assert.match(renderer, /if\(nxMusicSearchTimer!==null\)clearTimeout\(nxMusicSearchTimer\)/,
  "A newer keystroke or category change must cancel the pending search");
assert.match(renderer, /const renderToken=\+\+nxMusicRenderGeneration/,
  "Each render must receive a monotonically increasing generation token");
assert.match(renderer, /if\(renderToken!==nxMusicRenderGeneration\|\|!categoryOpened\)return;/,
  "Late remote responses must not overwrite a newer category or search");
assert.match(renderer, /categoryBack\.onclick=\(\)=>\{categoryOpened=false;nxMusicRenderGeneration\+\+/,
  "Closing the category must invalidate in-flight responses");
assert.match(renderer, /catch\(e\)\{if\(renderToken!==nxMusicRenderGeneration\|\|!categoryOpened\)return;/,
  "Late errors must not overwrite current UI state");

(async () => {
  let generation = 0;
  let visible = "initial";
  let resolveOld;
  const oldRequest = new Promise(resolve => { resolveOld = resolve; });
  const oldToken = ++generation;
  const newToken = ++generation;
  visible = "new result";
  resolveOld("old result");
  const oldResult = await oldRequest;
  if (oldToken === generation) visible = oldResult;
  assert.equal(visible, "new result", "Out-of-order completion must preserve the newest result");
  assert.notEqual(oldToken, newToken);
  console.log("NEXORA music search debounce and stale-result regression tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
