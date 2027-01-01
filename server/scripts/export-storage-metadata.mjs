import { Pool } from "pg";
import path from "node:path";
import { exportStorageMetadataSnapshot } from "../core/storage-metadata-export.mjs";

const connectionString = process.env.SUPABASE_DB_URL;
const destination = process.env.NEXORA_STORAGE_EXPORT_DIR;

if (!connectionString || !destination) {
  process.stderr.write("Storage metadata export configuration is incomplete.\n");
  process.exit(2);
}

const pool = new Pool({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 15000,
  statement_timeout: 30000,
  query_timeout: 35000,
  ssl: { rejectUnauthorized: true },
});

try {
  const result = await exportStorageMetadataSnapshot({
    pool,
    destination: path.resolve(destination),
    pageSize: 500,
    maxRows: 250000,
  });
  process.stdout.write(
    `Storage metadata captured: buckets=${result.tableCounts.buckets}, objects=${result.tableCounts.objects}, migrations=${result.tableCounts.migrations}.\n`,
  );
} catch {
  process.stderr.write(
    "Storage metadata export failed. Database details were withheld.\n",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
