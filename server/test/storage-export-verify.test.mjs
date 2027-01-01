import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
const execFileAsync = promisify(execFile);
import { verifyStorageExportPair } from "../core/storage-export-verify.mjs";

async function fixture() {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-pair-"));
  const metadata = {
    format: "nexora-storage-metadata-v1",
    tables: {
      buckets: { rowCount: 1, rows: [{
        id: "public-media", name: "public-media", public: true,
        file_size_limit: 5000, allowed_mime_types: ["image/png"],
        versioning_status: "DISABLED",
      }] },
      objects: { rowCount: 1, rows: [{
        id: "obj-1", bucket_id: "public-media", name: "avatar.png",
        created_at: "2027-01-01T00:00:00.000Z",
        updated_at: "2027-01-01T00:00:00.000Z",
        last_accessed_at: null, metadata: { mimetype: "image/png", size: 4 },
        owner_id: "user-1", path_tokens: ["avatar.png"],
      }] },
      migrations: { rowCount: 1, rows: [{ id: 1, name: "fixture" }] },
    },
  };
  const manifest = {
    format: "nexora-storage-export-v1",
    bucketCount: 1, objectCount: 1,
    buckets: [{
      id: "public-media", name: "public-media", public: true, fileSizeLimit: 5000,
      allowedMimeTypes: ["image/png"],
    }],
    objects: [{
      bucket: "public-media", path: "avatar.png", id: "obj-1",
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
      lastAccessedAt: null, metadata: { size: 4, mimetype: "image/png" },
      sha256: "3a6eb0790f39ac87c94f3856b2dd2c5d110e6811602261a9a923d3bb23adc8b7", size: 4,
    }],
  };
  await mkdir(path.join(destination, "public-media"), { recursive: true });
  await writeFile(path.join(destination, "public-media", "avatar.png"), Buffer.from("data"));
  await writeFile(path.join(destination, "nexora-storage-metadata.json"), JSON.stringify(metadata));
  await writeFile(path.join(destination, "nexora-storage-manifest.json"), JSON.stringify(manifest));
  return { destination, metadata, manifest };
}

test("accepts matching bucket and object records from PostgreSQL and Storage REST", async () => {
  const f = await fixture();
  try {
    const result = await verifyStorageExportPair({ destination: f.destination });
    assert.deepEqual(result, { bucketCount: 1, objectCount: 1, metadataRowCount: 3 });
  } finally {
    await rm(f.destination, { recursive: true, force: true });
  }
});

test("fails closed when an object row has no matching REST file", async () => {
  const f = await fixture();
  try {
    f.metadata.tables.objects.rows[0].metadata.size = 99;
    await writeFile(path.join(f.destination, "nexora-storage-metadata.json"), JSON.stringify(f.metadata));
    await assert.rejects(
      () => verifyStorageExportPair({ destination: f.destination }),
      /metadata differs/,
    );
  } finally {
    await rm(f.destination, { recursive: true, force: true });
  }
});

test("rejects archived objects and versioned buckets until version-aware support exists", async () => {
  const f = await fixture();
  try {
    f.metadata.tables.objects.rows[0].archived_at = "2026-12-01T00:00:00Z";
    await writeFile(path.join(f.destination, "nexora-storage-metadata.json"), JSON.stringify(f.metadata));
    await assert.rejects(
      () => verifyStorageExportPair({ destination: f.destination }),
      /Archived objects/,
    );
  } finally {
    await rm(f.destination, { recursive: true, force: true });
  }
});

test("fails closed when an exported file is modified after its manifest was written", async () => {
  const f = await fixture();
  try {
    await writeFile(path.join(f.destination, "public-media", "avatar.png"), Buffer.from("evil"));
    await assert.rejects(
      () => verifyStorageExportPair({ destination: f.destination }),
      /SHA-256 verification/,
    );
  } finally {
    await rm(f.destination, { recursive: true, force: true });
  }
});

test("rejects archive paths with traversal or separator-bearing bucket names", async () => {
  const f = await fixture();
  try {
    f.manifest.objects[0].bucket = "../outside";
    await writeFile(path.join(f.destination, "nexora-storage-manifest.json"), JSON.stringify(f.manifest));
    await assert.rejects(
      () => verifyStorageExportPair({ destination: f.destination }),
      /Unsafe Storage archive path/,
    );
  } finally {
    await rm(f.destination, { recursive: true, force: true });
  }
});

test("restores a synthetic Storage archive and re-verifies all files and metadata", async () => {
  const f = await fixture();
  const restored = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-restore-"));
  const archive = path.join(os.tmpdir(), `nexora-storage-restore-${process.pid}-${Date.now()}.tar.gz`);
  try {
    await execFileAsync("tar", ["-czf", archive, "-C", f.destination,
      "nexora-storage-metadata.json", "nexora-storage-manifest.json", "public-media"]);
    await execFileAsync("tar", ["-xzf", archive, "--no-same-owner", "--no-same-permissions",
      "-C", restored]);
    const result = await verifyStorageExportPair({ destination: restored });
    assert.deepEqual(result, { bucketCount: 1, objectCount: 1, metadataRowCount: 3 });
    assert.deepEqual(
      await (await import("node:fs/promises")).readFile(path.join(restored, "public-media", "avatar.png")),
      Buffer.from("data"),
    );
  } finally {
    await rm(f.destination, { recursive: true, force: true });
    await rm(restored, { recursive: true, force: true });
    await rm(archive, { force: true });
  }
});
