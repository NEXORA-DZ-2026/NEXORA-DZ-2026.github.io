import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { createSupabaseStorageRestClient, exportStorageSnapshot } from "../core/storage-export.mjs";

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


test("REST adapter authenticates requests, paginates by offset and downloads private object bytes", async () => {
  const observed = [];
  const server = createServer(async (req, res) => {
    observed.push({ method: req.method, url: req.url, apikey: req.headers.apikey,
      authorization: req.headers.authorization });
    if (req.url === "/storage/v1/bucket") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify([{ name: "private", public: false }]));
      return;
    }
    if (req.url === "/storage/v1/object/list/private") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(args.prefix === "" && args.offset === 0
        ? [{ name: "dir", id: null }]
        : args.prefix === "dir" && args.offset === 0
          ? [{ name: "file one.bin", id: "obj-1", metadata: { size: 3 } }]
          : []));
      return;
    }
    if (req.url === "/storage/v1/object/list/private") {
      res.writeHead(200).end("[]");
      return;
    }
    if (req.url === "/storage/v1/object/private/dir/file%20one.bin") {
      res.writeHead(200, { "content-type": "application/octet-stream" });
      res.end(Buffer.from([9, 8, 7]));
      return;
    }
    if (req.url === "/storage/v1/object/list/private/dir") {
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(args.offset === 0
        ? [{ name: "file one.bin", id: "obj-1", metadata: { size: 3 } }]
        : []));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-rest-"));
  try {
    const client = createSupabaseStorageRestClient({
      projectUrl: `http://127.0.0.1:${address.port}`,
      serviceKey: "synthetic-test-key",
    });
    const result = await exportStorageSnapshot({ client, destination, pageSize: 1 });
    assert.equal(result.objectCount, 1);
    const manifest = JSON.parse(await readFile(result.manifestPath, "utf8"));
    assert.equal(manifest.objects[0].path, "dir/file one.bin");
    assert.equal(manifest.objects[0].sha256, sha(Buffer.from([9, 8, 7])));
    assert.ok(observed.length >= 4);
    assert.ok(observed.every((entry) =>
      entry.apikey === "synthetic-test-key" &&
      entry.authorization === "Bearer synthetic-test-key"));
    assert.ok(observed.every((entry) => !entry.url.includes("synthetic-test-key")));
  } finally {
    await rm(destination, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

test("REST adapter rejects non-HTTPS remote endpoints", () => {
  assert.throws(() => createSupabaseStorageRestClient({
    projectUrl: "http://example.com",
    serviceKey: "synthetic",
  }), /HTTPS/);
});

test("REST adapter does not expose response bodies or credentials in errors", async () => {
  const server = createServer((_req, res) => {
    res.writeHead(403).end("secret response body");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const client = createSupabaseStorageRestClient({
      projectUrl: `http://127.0.0.1:${address.port}`,
      serviceKey: "synthetic-secret",
    });
    await assert.rejects(() => client.listBuckets(), (error) => {
      assert.equal(error.message, "Storage request failed with HTTP 403");
      assert.equal(error.message.includes("synthetic-secret"), false);
      assert.equal(error.message.includes("secret response body"), false);
      return true;
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});


test("refuses to write into a non-empty destination", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-existing-"));
  const marker = path.join(destination, "keep.txt");
  await import("node:fs/promises").then(({ writeFile }) => writeFile(marker, "keep"));
  try {
    await assert.rejects(
      () => exportStorageSnapshot({ client: fakeClient(), destination }),
      /destination must be empty/,
    );
    assert.equal(await readFile(marker, "utf8"), "keep");
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});


test("fails closed if an object changes between export and verification", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-mutated-"));
  const base = fakeClient();
  let downloads = 0;
  const client = {
    listBuckets: (...args) => base.listBuckets(...args),
    listObjects: (...args) => base.listObjects(...args),
    async downloadObject(bucket, objectPath) {
      downloads += 1;
      if (downloads === 2) return Buffer.from("changed bytes");
      return base.downloadObject(bucket, objectPath);
    },
  };
  try {
    await assert.rejects(
      () => exportStorageSnapshot({ client, destination }),
      /bytes changed or exceeded limits during verification/,
    );
    assert.equal((await readdir(destination)).includes("nexora-storage-manifest.json"), false);
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});

test("fails closed if the Storage object inventory changes during export", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-inventory-"));
  const base = fakeClient();
  let bucketListings = 0;
  const client = {
    async listBuckets() {
      bucketListings += 1;
      const buckets = await base.listBuckets();
      return bucketListings === 1 ? buckets : [...buckets, { name: "late-added-bucket" }];
    },
    listObjects: (...args) => base.listObjects(...args),
    downloadObject: (...args) => base.downloadObject(...args),
  };
  try {
    await assert.rejects(
      () => exportStorageSnapshot({ client, destination }),
      /bucket configuration changed during export/,
    );
    assert.equal((await readdir(destination)).includes("nexora-storage-manifest.json"), false);
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});


test("fails closed if bucket privacy or limits change during export", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-bucket-change-"));
  const base = fakeClient();
  let listings = 0;
  const client = {
    async listBuckets() {
      listings += 1;
      const buckets = await base.listBuckets();
      if (listings > 1) buckets[0].public = false;
      return buckets;
    },
    listObjects: (...args) => base.listObjects(...args),
    downloadObject: (...args) => base.downloadObject(...args),
  };
  try {
    await assert.rejects(
      () => exportStorageSnapshot({ client, destination }),
      /bucket configuration changed during export/,
    );
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});


test("enforces byte limits again during the Storage verification pass", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-verify-limit-"));
  const base = fakeClient();
  let downloads = 0;
  const client = {
    listBuckets: (...args) => base.listBuckets(...args),
    listObjects: (...args) => base.listObjects(...args),
    async downloadObject(bucket, objectPath) {
      downloads += 1;
      if (downloads === 2) return Buffer.alloc(20);
      return base.downloadObject(bucket, objectPath);
    },
  };
  try {
    await assert.rejects(
      () => exportStorageSnapshot({ client, destination, maxObjectBytes: 16 }),
      /bytes changed or exceeded limits during verification/,
    );
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});


test("REST adapter stops streaming a download once its byte limit is exceeded", async () => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/octet-stream" });
    res.end(Buffer.alloc(64));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const client = createSupabaseStorageRestClient({
      projectUrl: `http://127.0.0.1:${address.port}`,
      serviceKey: "synthetic",
      maxDownloadBytes: 8,
    });
    await assert.rejects(
      () => client.downloadObject("private", "large.bin"),
      /configured byte limit/,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("REST adapter refuses HTTP redirects rather than forwarding credentials", async () => {
  const server = createServer((_req, res) => {
    res.writeHead(302, { location: "https://example.invalid/collect" }).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    const client = createSupabaseStorageRestClient({
      projectUrl: `http://127.0.0.1:${address.port}`,
      serviceKey: "synthetic",
    });
    await assert.rejects(
      () => client.listBuckets(),
      /Storage request failed before receiving a response/,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
