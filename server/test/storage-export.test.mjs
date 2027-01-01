import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { exportStorageSnapshot } from "../core/storage-export.mjs";

function sha(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function fakeClient() {
  const objects = {
    "public-media": {
      "": [
        { name: "avatars", id: null },
        { name: "hello.txt", id: "file-1", created_at: "2027-01-01T00:00:00Z",
          metadata: { mimetype: "text/plain" } },
      ],
      "avatars": [
        { name: "profile.png", id: "file-2", updated_at: "2027-01-01T00:00:00Z",
          metadata: { mimetype: "image/png", size: 3 } },
      ],
    },
    "private-media": {
      "": [{ name: "proof.pdf", id: "file-3", metadata: { mimetype: "application/pdf" } }],
    },
  };
  const bytes = new Map([
    ["public-media/hello.txt", Buffer.from("hello")],
    ["public-media/avatars/profile.png", Buffer.from([1, 2, 3])],
    ["private-media/proof.pdf", Buffer.from("private-proof")],
  ]);
  return {
    async listBuckets() {
      return [
        { name: "public-media", public: true, file_size_limit: 5000,
          allowed_mime_types: ["image/png", "text/plain"] },
        { name: "private-media", public: false },
      ];
    },
    async listObjects(bucket, prefix, offset, limit) {
      return (objects[bucket]?.[prefix] ?? []).slice(offset, offset + limit);
    },
    async downloadObject(bucket, objectPath) {
      const value = bytes.get(`${bucket}/${objectPath}`);
      if (!value) throw new Error("missing fixture");
      return Buffer.from(value);
    },
  };
}

test("exports public and private buckets, traverses folders, paginates and verifies manifest hashes", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-"));
  try {
    const result = await exportStorageSnapshot({
      client: fakeClient(), destination, pageSize: 1,
    });
    assert.equal(result.bucketCount, 2);
    assert.equal(result.objectCount, 3);
    assert.equal(result.totalBytes, 5 + 3 + 13);

    const manifest = JSON.parse(await readFile(result.manifestPath, "utf8"));
    assert.equal(manifest.format, "nexora-storage-export-v1");
    assert.equal(manifest.buckets.find((b) => b.name === "private-media").public, false);
    assert.equal(manifest.objects.length, 3);
    for (const item of manifest.objects) {
      const data = await readFile(path.join(destination, item.bucket, ...item.path.split("/")));
      assert.equal(data.byteLength, item.size);
      assert.equal(sha(data), item.sha256);
    }
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});

test("rejects path traversal before writing an object", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-"));
  const client = fakeClient();
  client.listObjects = async () => [{ name: "../escape.txt", id: "bad" }];
  await assert.rejects(
    () => exportStorageSnapshot({ client, destination }),
    /Unsafe Storage object name/,
  );
  const entries = await readdir(destination);
  assert.equal(entries.includes("escape.txt"), false);
  await rm(destination, { recursive: true, force: true });
});

test("fails closed when a download exceeds the configured object limit", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-"));
  const client = fakeClient();
  client.downloadObject = async () => Buffer.alloc(8);
  await assert.rejects(
    () => exportStorageSnapshot({ client, destination, maxObjectBytes: 4 }),
    /maxObjectBytes/,
  );
  await rm(destination, { recursive: true, force: true });
});

test("rejects duplicate bucket names", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-"));
  const client = fakeClient();
  client.listBuckets = async () => [{ name: "same" }, { name: "same" }];
  await assert.rejects(
    () => exportStorageSnapshot({ client, destination }),
    /Duplicate bucket/,
  );
  await rm(destination, { recursive: true, force: true });
});

test("requires a valid adapter and bounded pagination", async () => {
  await assert.rejects(
    () => exportStorageSnapshot({ client: {}, destination: "/tmp/unused" }),
    /read-only Storage adapter/,
  );
  await assert.rejects(
    () => exportStorageSnapshot({ client: fakeClient(), destination: "/tmp/unused", pageSize: 5000 }),
    /pageSize/,
  );
});
