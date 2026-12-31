/**
 * NEXORA external-origin inventory.
 * Reports source-referenced origins only; never prints URL paths or query strings.
 * Run: deno run --allow-read=. scripts/audit-external-origins.ts
 */
const SKIP = new Set([".git", "node_modules", "dist", "build", ".next", "coverage"]);
const EXTENSIONS = new Set([".html", ".htm", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".json", ".webmanifest", ".css", ".scss", ".yml", ".yaml", ".toml", ".xml", ".gradle", ".properties", ".kt", ".java", ".swift", ".plist", ".sh", ".sql"]);
const URL_PATTERN = /https?:\\/\\/[^\\s"'<>)}\\]]+/g;
const found = new Map<string, { files: Set<string>; count: number }>();

async function walk(dir: string): Promise<void> {
  for await (const entry of Deno.readDir(dir)) {
    if (entry.isDirectory) {
      if (!SKIP.has(entry.name)) await walk(`${dir}/${entry.name}`);
      continue;
    }
    if (!entry.isFile) continue;
    const path = `${dir}/${entry.name}`.replace(/^\\.\\//, "");
    if (!EXTENSIONS.has(path.slice(path.lastIndexOf(".")).toLowerCase())) continue;
    let source: string;
    try { source = await Deno.readTextFile(path); } catch { continue; }
    for (const raw of source.match(URL_PATTERN) ?? []) {
      try {
        const origin = new URL(raw.replace(/[.,;]+$/, "")).origin;
        const item = found.get(origin) ?? { files: new Set<string>(), count: 0 };
        item.files.add(path);
        item.count++;
        found.set(origin, item);
      } catch { /* Ignore malformed URL-like text. */ }
    }
  }
}

await walk(".");
const rows = [...found.entries()].sort(([a], [b]) => a.localeCompare(b));
console.log("NEXORA external-origin inventory (static source references, not runtime traffic)");
console.log(`Unique origins: ${rows.length}`);
for (const [origin, item] of rows) {
  console.log(`\\n${origin} | references: ${item.count} | files: ${item.files.size}`);
  for (const file of [...item.files].sort()) console.log(`  - ${file}`);
}
console.log("\\nLimitations: dynamic URLs, DNS, runtime network traffic and provider-side dependencies require separate audits.");
