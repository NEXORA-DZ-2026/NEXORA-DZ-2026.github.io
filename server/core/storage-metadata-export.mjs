import { lstat, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const TABLES = Object.freeze([
  { name: "buckets", order: "id" },
  { name: "objects", order: "bucket_id, name, id" },
  { name: "migrations", order: "id" },
]);

/**
 * Capture Supabase-managed Storage metadata without modifying managed tables.
 * Runs all reads in one repeatable-read, read-only transaction.
 * The result is a recovery/inventory record; it is NOT SQL to replay into
 * another Supabase project's managed storage schema.
 */
export async function exportStorageMetadataSnapshot({
  pool,
  destination,
  pageSize = 500,
  maxRows = 250000,
}) {
  if (!pool || typeof pool.connect !== "function") {
    throw new TypeError("A PostgreSQL pool is required");
  }
  if (typeof destination !== "string" || !destination ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 5000 ||
      !Number.isSafeInteger(maxRows) || maxRows < 1) {
    throw new TypeError("Invalid Storage metadata export configuration");
  }

  const root = path.resolve(destination);
  const stat = await lstat(root);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new TypeError("Storage metadata destination must be a real directory");
  }

  const client = await pool.connect();
  const snapshot = {
    format: "nexora-storage-metadata-v1",
    createdAt: new Date().toISOString(),
    consistency: "single PostgreSQL REPEATABLE READ READ ONLY transaction",
    tables: {},
  };
  let transactionStarted = false;
  const output = path.join(root, "nexora-storage-metadata.json");
  const temporary = `${output}.part`;

  try {
    await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    transactionStarted = true;

    let totalRows = 0;
    for (const table of TABLES) {
      const rows = [];
      let offset = 0;
      for (;;) {
        const result = await client.query(
          `SELECT to_jsonb(t) AS row FROM storage.${table.name} AS t ORDER BY ${table.order} LIMIT $1 OFFSET $2`,
          [pageSize, offset],
        );
        if (!Array.isArray(result.rows)) {
          throw new TypeError("PostgreSQL metadata page did not return rows");
        }
        if (totalRows + result.rows.length > maxRows) {
          throw new RangeError("Storage metadata export exceeded maxRows");
        }
        for (const record of result.rows) {
          if (!record || !record.row || typeof record.row !== "object" ||
              Array.isArray(record.row)) {
            throw new TypeError("Invalid Storage metadata row");
          }
          rows.push(record.row);
        }
        totalRows += result.rows.length;
        offset += result.rows.length;
        if (result.rows.length < pageSize) break;
      }
      snapshot.tables[table.name] = { rowCount: rows.length, rows };
    }

    await client.query("COMMIT");
    transactionStarted = false;
    await writeFile(temporary, JSON.stringify(snapshot, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
    await rename(temporary, output);
    return Object.freeze({
      tableCounts: Object.freeze(Object.fromEntries(
        Object.entries(snapshot.tables).map(([name, value]) => [name, value.rowCount]),
      )),
      totalRows,
      outputPath: output,
    });
  } catch (error) {
    if (transactionStarted) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original error */ }
    }
    await rm(temporary, { force: true });
    throw error;
  } finally {
    client.release();
  }
}
