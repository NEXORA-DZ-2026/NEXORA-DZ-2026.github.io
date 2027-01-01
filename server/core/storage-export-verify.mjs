import { readFile } from "node:fs/promises";
import path from "node:path";

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function same(a, b) {
  return JSON.stringify(stable(a ?? null)) === JSON.stringify(stable(b ?? null));
}

function sameTime(a, b) {
  if (a == null || b == null) return a == null && b == null;
  const left = Date.parse(a);
  const right = Date.parse(b);
  return Number.isFinite(left) && Number.isFinite(right) && left === right;
}

function sameLimit(a, b) {
  if (a == null || b == null) return a == null && b == null;
  return Number(a) === Number(b);
}

/**
 * Cross-checks the REST object export against the PostgreSQL metadata snapshot.
 * Refuses versioned/archived Storage states until version bytes have a supported
 * version-aware export and restore implementation.
 */
export async function verifyStorageExportPair({ destination }) {
  if (typeof destination !== "string" || !destination) {
    throw new TypeError("A Storage export directory is required");
  }
  const root = path.resolve(destination);
  const [metadataText, manifestText] = await Promise.all([
    readFile(path.join(root, "nexora-storage-metadata.json"), "utf8"),
    readFile(path.join(root, "nexora-storage-manifest.json"), "utf8"),
  ]);
  const metadata = JSON.parse(metadataText);
  const manifest = JSON.parse(manifestText);
  if (metadata?.format !== "nexora-storage-metadata-v1" ||
      manifest?.format !== "nexora-storage-export-v1") {
    throw new TypeError("Unsupported Storage export format");
  }

  const bucketRows = metadata.tables?.buckets?.rows;
  const objectRows = metadata.tables?.objects?.rows;
  if (!Array.isArray(bucketRows) || !Array.isArray(objectRows) ||
      metadata.tables.buckets.rowCount !== bucketRows.length ||
      metadata.tables.objects.rowCount !== objectRows.length ||
      !Array.isArray(manifest.buckets) || !Array.isArray(manifest.objects)) {
    throw new TypeError("Storage export metadata is incomplete");
  }

  const buckets = new Map();
  for (const row of bucketRows) {
    if (!row || typeof row.id !== "string" || typeof row.name !== "string" ||
        buckets.has(row.id)) {
      throw new TypeError("Invalid or duplicate Storage bucket metadata");
    }
    if (row.versioning_status && row.versioning_status !== "DISABLED") {
      throw new Error("Versioned Storage buckets are not supported by this export version");
    }
    buckets.set(row.id, row);
  }

  const manifestBuckets = new Map();
  for (const bucket of manifest.buckets) {
    if (!bucket || typeof bucket.name !== "string" || manifestBuckets.has(bucket.name)) {
      throw new TypeError("Invalid or duplicate Storage bucket manifest entry");
    }
    manifestBuckets.set(bucket.name, bucket);
  }
  if (manifestBuckets.size !== buckets.size) {
    throw new Error("Storage bucket count differs between PostgreSQL and REST exports");
  }
  for (const [id, row] of buckets) {
    const item = manifestBuckets.get(row.name);
    if (!item || item.id !== row.id ||
        item.public !== (row.public === true) ||
        !sameLimit(item.fileSizeLimit, row.file_size_limit) ||
        !same(item.allowedMimeTypes, row.allowed_mime_types)) {
      throw new Error("Storage bucket configuration differs between exports");
    }
  }

  const dbObjects = new Map();
  for (const row of objectRows) {
    if (!row || typeof row.bucket_id !== "string" || typeof row.name !== "string") {
      throw new TypeError("Invalid Storage object metadata row");
    }
    if (row.archived_at != null || row.is_delete_marker === true) {
      throw new Error("Archived objects and delete markers require version-aware export");
    }
    const bucket = buckets.get(row.bucket_id);
    if (!bucket) throw new Error("Storage object references an unknown bucket");
    const key = `${bucket.name}/${row.name}`;
    if (dbObjects.has(key)) throw new Error("Duplicate current Storage object metadata");
    dbObjects.set(key, row);
  }

  const files = new Map();
  for (const item of manifest.objects) {
    if (!item || typeof item.bucket !== "string" || typeof item.path !== "string") {
      throw new TypeError("Invalid Storage object manifest entry");
    }
    const key = `${item.bucket}/${item.path}`;
    if (files.has(key)) throw new Error("Duplicate Storage object file manifest entry");
    files.set(key, item);
  }
  if (files.size !== dbObjects.size || manifest.objectCount !== files.size) {
    throw new Error("Storage object count differs between PostgreSQL and REST exports");
  }

  for (const [key, row] of dbObjects) {
    const item = files.get(key);
    if (!item || item.id !== row.id ||
        !sameTime(item.createdAt, row.created_at) ||
        !sameTime(item.updatedAt, row.updated_at) ||
        !sameTime(item.lastAccessedAt, row.last_accessed_at) ||
        !same(item.metadata, row.metadata)) {
      throw new Error("Storage object metadata differs between PostgreSQL and REST exports");
    }
  }

  return Object.freeze({
    bucketCount: buckets.size,
    objectCount: files.size,
    metadataRowCount: bucketRows.length + objectRows.length +
      (metadata.tables?.migrations?.rowCount ?? 0),
  });
}
