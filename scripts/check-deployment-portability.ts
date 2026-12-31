const read = (path: string) => Deno.readTextFile(path);
const [index, tracking, config, worker, manifest, gradle] = await Promise.all([
  read("index.html"),
  read("track.html"),
  read("nexora-config.js"),
  read("sw.js"),
  read("android/app/src/main/AndroidManifest.xml"),
  read("android/app/build.gradle.kts")
]);
const checks: [string, boolean][] = [
  ["Main page loads same-origin deployment config before Supabase SDK", index.indexOf('./nexora-config.js') >= 0 && index.indexOf('./nexora-config.js') < index.indexOf('supabase-js@2')],
  ["Tracking page loads same-origin deployment config before Supabase SDK", tracking.indexOf('./nexora-config.js') >= 0 && tracking.indexOf('./nexora-config.js') < tracking.indexOf('supabase-js@2')],
  ["Main page contains no hard-coded Supabase project origin", !index.includes("https://axobukkkzamsejlemzhn.supabase.co")],
  ["Tracking page contains no hard-coded Supabase project origin", !tracking.includes("https://axobukkkzamsejlemzhn.supabase.co")],
  ["Main page gets backend URL and publishable key from config", index.includes("window.NEXORA_CONFIG.supabaseUrl") && index.includes("window.NEXORA_CONFIG.supabasePublishableKey")],
  ["AI functions use configured function URL builder", index.includes('functionsUrl("nexora-ai-chat")') && index.includes('functionsUrl("nexora-ai-image")')],
  ["Mascot public asset uses configured storage URL builder", index.includes('storagePublicUrl("public-media/nexora-ai/mascot.png")')],
  ["Service worker precaches deployment config", worker.includes('"./nexora-config.js"')],
  ["Android manifest uses configurable base URL placeholder", manifest.includes('${nexoraBaseUrl}') && gradle.includes('manifestPlaceholders["nexoraBaseUrl"]')],
  ["Android base URL can be overridden without source edits", gradle.includes('gradleProperty("nexoraBaseUrl")')]
];
let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}`);
  if (!ok) failed++;
}
console.log(`Deployment portability checks: ${checks.length - failed}/${checks.length} passed`);
if (failed) Deno.exit(1);
