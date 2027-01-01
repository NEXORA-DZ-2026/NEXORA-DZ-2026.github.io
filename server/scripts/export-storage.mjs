import path from "node:path";
import { createSupabaseStorageRestClient, exportStorageSnapshot } from "../core/storage-export.mjs";

const projectUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const destination = process.env.NEXORA_STORAGE_EXPORT_DIR;

if (!projectUrl || !serviceKey || !destination) {
  process.stderr.write("Storage export configuration is incomplete.\n");
  process.exit(2);
}

try {
  const client = createSupabaseStorageRestClient({
    projectUrl,
    serviceKey,
    maxDownloadBytes: 250 * 1024 * 1024,
  });
  const result = await exportStorageSnapshot({
    client,
    destination: path.resolve(destination),
    pageSize: 100,
    maxObjects: 100000,
    maxFolders: 100000,
    maxDepth: 64,
    maxObjectBytes: 250 * 1024 * 1024,
    maxTotalBytes: 5 * 1024 * 1024 * 1024,
  });
  process.stdout.write(
    `Storage export completed: buckets=${result.bucketCount}, objects=${result.objectCount}, bytes=${result.totalBytes}.\n`,
  );
} catch {
  process.stderr.write(
    "Storage export failed. Details were withheld to protect credentials and object metadata.\n",
  );
  process.exit(1);
}
