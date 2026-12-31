const paths = [
  "supabase/functions/nexora-ai-runtime/index.ts",
  "supabase/functions/nexora-ai-runtime/policy.ts",
];
const forbidden = [
  "api.openai.com",
  "api.anthropic.com",
  "generativelanguage.googleapis.com",
  "api.replicate.com",
  "api.runwayml.com",
];
let failures = 0;
for (const path of paths) {
  const source = await Deno.readTextFile(path);
  for (const endpoint of forbidden) {
    if (source.toLowerCase().includes(endpoint)) {
      console.error(`FAIL: forbidden external AI endpoint found in ${path}: ${endpoint}`);
      failures++;
    }
  }
}
const runtime = await Deno.readTextFile(paths[0]);
if (!runtime.includes("NEXORA_PRIVATE_RUNTIME_URL")) {
  console.error("FAIL: private runtime endpoint is not configured through a server environment variable");
  failures++;
}
if (/fallback\s*:\s*["'](?:openai|anthropic|replicate|runway)/i.test(runtime)) {
  console.error("FAIL: external AI fallback configuration detected");
  failures++;
}
if (failures > 0) throw new Error(`NEXORA independence source checks failed: ${failures}`);
console.log("PASS: private AI gateway source contains no known external AI provider endpoint or configured provider fallback.");
console.log("NOTE: this is a source guard, not a runtime network-isolation test.");
