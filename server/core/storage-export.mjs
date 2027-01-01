import { createHash } from "node:crypto";
import { lstat, mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

function safeSegment(value, label) {
  if (typeof value !== "string" || !value || value === "." || value === ".." ||
      value.includes("/") || value.includes("\\") || value.includes("\0")) {
    throw new TypeError(`Unsafe ${label}`);
  }
  return value;
}

function normalizeObject(bucket, prefix, item) {
  if (!item || typeof item !== "object") throw new TypeError("Invalid Storage list entry");
  const name = safeSegment(item.name, "Storage object name");
  const isFolder = item.id == null;
  const objectPath = prefix ? `${prefix}/${name}` : name;
  return { bucket, name, objectPath, isFolder, item };
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function stableJson(value) {
  if (Array.isArray(value)) return value.map(stableJson);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableJson(value[key])]));
  }
  return value;
}

async function verifyStorageSnapshot(client, buckets, expected, {
  pageSize, maxObjects, maxFolders, maxDepth, maxObjectBytes, maxTotalBytes,
}) {
  const currentBuckets = await client.listBuckets();
  if (!Array.isArray(currentBuckets)) throw new TypeError("Bucket verification must return an array");
  const bucketSignature = (items) => items.map((item) => ({
    name: safeSegment(item?.name, "bucket name"),
    public: item.public === true,
    fileSizeLimit: item.file_size_limit ?? null,
    allowedMimeTypes: Array.isArray(item.allowed_mime_types)
      ? [...item.allowed_mime_types].sort() : null,
  })).sort((a, b) => a.name.localeCompare(b.name));
  if (JSON.stringify(bucketSignature(currentBuckets)) !==
      JSON.stringify(bucketSignature(buckets))) {
    throw new Error("Storage bucket configuration changed during export");
  }

  const current = new Map();
  let verifiedBytes = 0;
  for (const bucket of currentBuckets) {
    const pending = [{ prefix: "", depth: 0 }];
    const visited = new Set();
    while (pending.length) {
      const { prefix, depth } = pending.shift();
      if (visited.has(prefix)) throw new Error("Repeated folder during Storage verification");
      visited.add(prefix);
      let offset = 0;
      for (;;) {
        const page = await client.listObjects(bucket.name, prefix, offset, pageSize);
        if (!Array.isArray(page)) throw new TypeError("Storage verification page must be an array");
        for (const item of page) {
          const entry = normalizeObject(bucket.name, prefix, item);
          if (entry.isFolder) {
            if (depth >= maxDepth || visited.size + pending.length >= maxFolders) {
              throw new RangeError("Storage verification exceeded folder traversal limits");
            }
            pending.push({ prefix: entry.objectPath, depth: depth + 1 });
          } else {
            const key = `${bucket.name}/${entry.objectPath}`;
            if (current.has(key)) throw new Error("Duplicate object during Storage verification");
            if (current.size >= maxObjects) throw new RangeError("Storage verification exceeded maxObjects");
            current.set(key, item);
          }
        }
        offset += page.length;
        if (page.length < pageSize) break;
      }
    }
  }
  if (current.size !== expected.size) throw new Error("Storage object set changed during export");
  for (const [key, original] of expected) {
    const latest = current.get(key);
    if (!latest || (latest.id ?? null) !== original.id ||
        (latest.updated_at ?? null) !== original.updated_at ||
        JSON.stringify(stableJson(latest.metadata ?? null)) !==
          JSON.stringify(stableJson(original.metadata ?? null))) {
      throw new Error("Storage object metadata changed during export");
    }
    const separator = key.indexOf("/");
    const bucket = key.slice(0, separator);
    const objectPath = key.slice(separator + 1);
    const bytes = await client.downloadObject(bucket, objectPath);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > maxObjectBytes ||
        verifiedBytes + bytes.byteLength > maxTotalBytes ||
        digest(bytes) !== original.sha256) {
      throw new Error("Storage object bytes changed or exceeded limits during verification");
    }
    verifiedBytes += bytes.byteLength;
  }
}


/**
 * Supabase Storage REST adapter for server-side backup jobs.
 * Use a server-only secret key. Never pass this adapter to browser code.
 */
export function createSupabaseStorageRestClient({
  projectUrl,
  serviceKey,
  fetchImpl = fetch,
  timeoutMs = 30000,
  maxDownloadBytes = 250 * 1024 * 1024,
}) {
  if (typeof projectUrl !== "string" || typeof serviceKey !== "string" ||
      !serviceKey || typeof fetchImpl !== "function" ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 ||
      !Number.isSafeInteger(maxDownloadBytes) || maxDownloadBytes < 1) {
    throw new TypeError("Storage REST client requires projectUrl, serviceKey and fetch");
  }
  const base = new URL(projectUrl);
  const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(base.hostname);
  if (base.username || base.password || base.search || base.hash) {
    throw new TypeError("Storage endpoint URL must not contain credentials or query parameters");
  }
  if (base.protocol !== "https:" && !(isLoopback && base.protocol === "http:")) {
    throw new TypeError("Storage REST endpoint must use HTTPS");
  }
  const root = new URL("/storage/v1/", base);
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  async function request(url, init = {}) {
    let response;
    try {
      response = await fetchImpl(url, {
        ...init,
        headers: { ...headers, ...init.headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
    } catch {
      throw new Error("Storage request failed before receiving a response");
    }
    if (!response.ok) {
      throw new Error(`Storage request failed with HTTP ${response.status}`);
    }
    return response;
  }

  return Object.freeze({
    async listBuckets() {
      const response = await request(new URL("bucket", root));
      const value = await response.json();
      if (!Array.isArray(value)) throw new TypeError("Invalid Storage bucket response");
      return value;
    },
    async listObjects(bucket, prefix, offset, limit) {
      const url = new URL(`object/list/${encodeURIComponent(bucket)}`, root);
      const response = await request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          prefix,
          limit,
          offset,
          sortBy: { column: "name", order: "asc" },
        }),
      });
      const value = await response.json();
      if (!Array.isArray(value)) throw new TypeError("Invalid Storage object-list response");
      return value;
    },
    async downloadObject(bucket, objectPath) {
      const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
      const url = new URL(
        `object/${encodeURIComponent(bucket)}/${encodedPath}`,
        root,
      );
      const response = await request(url);
      if (!response.body) throw new Error("Storage download response had no body");
      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxDownloadBytes) {
            await reader.cancel();
            throw new RangeError("Storage download exceeded configured byte limit");
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const output = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        output.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return output;
    },
  });
}

/**
 * Export Storage through an injected, read-only adapter.
 * Adapter contract:
 *   listBuckets() -> [{name, public, file_size_limit, allowed_mime_types}]
 *   listObjects(bucket, prefix, offset, limit) -> [{name, id, ...metadata}]
 *   downloadObject(bucket, objectPath) -> Uint8Array | Buffer
 *
 * This module never logs credentials or URLs. The caller must supply a fresh
 * destination directory and encrypt the completed directory before upload.
 */
export async function exportStorageSnapshot({
  client,
  destination,
  pageSize = 100,
  maxObjects = 100000,
  maxFolders = 100000,
  maxDepth = 64,
  maxObjectBytes = 250 * 1024 * 1024,
  maxTotalBytes = 5 * 1024 * 1024 * 1024,
}) {
  if (!client || typeof client.listBuckets !== "function" ||
      typeof client.listObjects !== "function" ||
      typeof client.downloadObject !== "function") {
    throw new TypeError("A read-only Storage adapter is required");
  }
  if (typeof destination !== "string" || !destination) {
    throw new TypeError("A destination directory is required");
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000) {
    throw new RangeError("pageSize must be between 1 and 1000");
  }
  if (!Number.isInteger(maxObjects) || maxObjects < 1 ||
      !Number.isInteger(maxFolders) || maxFolders < 1 ||
      !Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 256 ||
      !Number.isSafeInteger(maxObjectBytes) || maxObjectBytes < 1 ||
      !Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1) {
    throw new RangeError("Invalid export safety limits");
  }

  const root = path.resolve(destination);
  await mkdir(root, { recursive: true });
  const rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new TypeError("Storage export destination must be a real directory");
  }
  if ((await readdir(root)).length !== 0) {
    throw new Error("Storage export destination must be empty");
  }
  const buckets = await client.listBuckets();
  if (!Array.isArray(buckets)) throw new TypeError("Bucket listing must be an array");

  const manifest = {
    format: "nexora-storage-export-v1",
    createdAt: new Date().toISOString(),
    bucketCount: buckets.length,
    objectCount: 0,
    totalBytes: 0,
    buckets: [],
    objects: [],
  };
  const seenBuckets = new Set();
  const seenObjects = new Set();
  const expectedObjects = new Map();

  for (const rawBucket of buckets) {
    const bucketName = safeSegment(rawBucket?.name, "bucket name");
    if (seenBuckets.has(bucketName)) throw new Error("Duplicate bucket in Storage listing");
    seenBuckets.add(bucketName);
    const bucketDir = path.join(root, bucketName);
    await mkdir(bucketDir, { recursive: true });
    manifest.buckets.push({
      id: typeof rawBucket.id === "string" ? rawBucket.id : bucketName,
      name: bucketName,
      public: rawBucket.public === true,
      fileSizeLimit: rawBucket.file_size_limit ?? null,
      allowedMimeTypes: Array.isArray(rawBucket.allowed_mime_types)
        ? [...rawBucket.allowed_mime_types] : null,
    });

    const pending = [{ prefix: "", depth: 0 }];
    const visitedPrefixes = new Set();
    while (pending.length) {
      const { prefix, depth } = pending.shift();
      if (visitedPrefixes.has(prefix)) throw new Error("Repeated Storage folder path");
      visitedPrefixes.add(prefix);
      let offset = 0;
      for (;;) {
        const page = await client.listObjects(bucketName, prefix, offset, pageSize);
        if (!Array.isArray(page)) throw new TypeError("Storage object page must be an array");
        for (const rawItem of page) {
          const entry = normalizeObject(bucketName, prefix, rawItem);
          if (entry.isFolder) {
            if (depth >= maxDepth || visitedPrefixes.size + pending.length >= maxFolders) {
              throw new RangeError("Storage export exceeded folder traversal limits");
            }
            pending.push({ prefix: entry.objectPath, depth: depth + 1 });
            continue;
          }
          const key = `${bucketName}/${entry.objectPath}`;
          if (seenObjects.has(key)) throw new Error("Duplicate Storage object path");
          seenObjects.add(key);
          if (manifest.objectCount >= maxObjects) {
            throw new RangeError("Storage export exceeded maxObjects");
          }

          const bytes = await client.downloadObject(bucketName, entry.objectPath);
          if (!(bytes instanceof Uint8Array)) {
            throw new TypeError("Storage download must return bytes");
          }
          if (bytes.byteLength > maxObjectBytes) {
            throw new RangeError("Storage object exceeded maxObjectBytes");
          }
          const relativePath = path.join(bucketName, ...entry.objectPath.split("/"));
          const outputPath = path.join(root, relativePath);
          await mkdir(path.dirname(outputPath), { recursive: true });
          const temporaryPath = `${outputPath}.nexora-part`;
          try {
            await writeFile(temporaryPath, bytes, { flag: "wx", mode: 0o600 });
            await rename(temporaryPath, outputPath);
          } catch (error) {
            await rm(temporaryPath, { force: true });
            throw error;
          }

          if (manifest.totalBytes + bytes.byteLength > maxTotalBytes) {
            await rm(outputPath, { force: true });
            throw new RangeError("Storage export exceeded maxTotalBytes");
          }
          const fileHash = digest(bytes);
          const objectRecord = {
            bucket: bucketName,
            path: entry.objectPath,
            size: bytes.byteLength,
            sha256: fileHash,
            id: typeof rawItem.id === "string" ? rawItem.id : null,
            createdAt: rawItem.created_at ?? null,
            updatedAt: rawItem.updated_at ?? null,
            lastAccessedAt: rawItem.last_accessed_at ?? null,
            metadata: rawItem.metadata && typeof rawItem.metadata === "object"
              ? rawItem.metadata : null,
          };
          manifest.objects.push(objectRecord);
          expectedObjects.set(key, {
            id: rawItem.id ?? null,
            updated_at: rawItem.updated_at ?? null,
            metadata: rawItem.metadata ?? null,
            sha256: fileHash,
          });
          manifest.objectCount += 1;
          manifest.totalBytes += bytes.byteLength;
        }
        offset += page.length;
        if (page.length < pageSize) break;
      }
    }
  }

  await verifyStorageSnapshot(client, buckets, expectedObjects, {
    pageSize, maxObjects, maxFolders, maxDepth, maxObjectBytes, maxTotalBytes,
  });

  manifest.objects.sort((a, b) =>
    a.bucket.localeCompare(b.bucket) || a.path.localeCompare(b.path));
  const manifestPath = path.join(root, "nexora-storage-manifest.json");
  const manifestTemp = `${manifestPath}.part`;
  await writeFile(manifestTemp, JSON.stringify(manifest, null, 2), {
    flag: "wx", mode: 0o600,
  });
  await rename(manifestTemp, manifestPath);
  return Object.freeze({
    bucketCount: manifest.bucketCount,
    objectCount: manifest.objectCount,
    totalBytes: manifest.totalBytes,
    manifestPath,
  });
}
