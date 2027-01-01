import path from "node:path";
import { verifyStorageExportPair } from "../core/storage-export-verify.mjs";

const destination = process.env.NEXORA_STORAGE_EXPORT_DIR;
if (!destination) {
  process.stderr.write("Storage export verification directory is missing.\n");
  process.exit(2);
}

try {
  const result = await verifyStorageExportPair({ destination: path.resolve(destination) });
  process.stdout.write(
    `Storage export pair verified: buckets=${result.bucketCount}, objects=${result.objectCount}.\n`,
  );
} catch {
  process.stderr.write(
    "Storage export pair verification failed. No archive will be uploaded.\n",
  );
  process.exit(1);
}
