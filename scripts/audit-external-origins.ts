/**
 * NEXORA external-origin inventory.
 * Reports origins referenced by executable/configuration source without exposing
 * URL paths, query strings, credentials, or fragments.
 *
 * Run: deno run --allow-read=. scripts/audit-external-origins.ts
 */
const ROOT = ".";
const SKIP = new Set([".git", "node_modules", "dist", "build", ".next", "coverage"]);
const EXTENSIONS = new Set([
  ".html", ".htm", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx",
  ".json", ".webmanifest", ".css", ".scss", ".yml", ".yaml",
  ".toml", ".xml", ".gradle", ".properties", ".kt", ".java",
  ".swift", ".plist", ".sh", ".sql",
]);
const URL_PATTERN = /https?:\\/\\/[^\\s"'\x60<>)}\\]]+/g;
const found = new Map<string, { files: Set<string>; count: number }>();

async function walk(dir: string): Promise<void> {
  for await (const entry of Deno.readDir(dir)) {
    if (entry.isDirectory) {
      if (!SKIP.has(entry.name)) await walk(`${dir}/${entry.name}`);
      continue;
    }
    if (!entry.isFile) continue;
    const path = `${dir}/${entry.name}`.replace(/^\.\\//, "");
    const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
    if (!EXTENSIONS.has(extension)) continue;
    let source: string;
    try { source = await Deno.readTextFile(path); } catch { continue; }
    const urls = source.match(URL_PATTERN) ?? [];
    for (const raw of urls) {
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

await walk(ROOT);
const rows = [...found.entries()].sort(([a], [b]) => a.localeCompare(b));
console.log("NEXORA external-origin inventory (source references; not proof of runtime traffic)");
console.log(`Unique origins: ${rows.length}`);
for (const [origin, item] of rows) {
  console.log(`\\n${origin} | references: ${item.count} | files: ${item.files.size}`);
  for (const file of [...item.files].sort()) console.log(`  - ${file}`);
}
console.log("\\nThis is a static source scan. It does not discover dynamically assembled URLs, DNS dependencies, browser traffic, secrets, or provider-side behavior.");
