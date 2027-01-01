import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { exportStorageMetadataSnapshot } from "../core/storage-metadata-export.mjs";

function fixturePool({ failOnObjects = false } = {}) {
  const data = {
    buckets: [{ id: "b1", name: "public-media", public: true }],
    objects: [
      { id: "o1", bucket_id: "b1", name: "a.png", owner_id: "user-1",
        path_tokens: ["a.png"], version: "v1", metadata: { size: 3 } },
      { id: "o2", bucket_id: "b1", name: "b.png", archived_at: null,
        is_versioned: false, user_metadata: { label: "fixture" } },
    ],
    migrations: [{ id: 1, name: "fixture", hash: "abc", executed_at: null }],
  };
  const calls = [];
  return {
    calls,
    async connect() {
      return {
        async query(sql, values = []) {
          calls.push({ sql, values });
          if (sql.startsWith("BEGIN")) return { rows: [] };
          if (sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
          const table = ["buckets", "objects", "migrations"]
            .find((name) => sql.includes(`storage.${name} AS t`));
          if (!table) throw new Error("Unexpected SQL");
          if (failOnObjects && table === "objects") throw new Error("fixture failure");
          const [limit, offset] = values;
          return {
            rows: data[table].slice(offset, offset + limit).map((row) => ({ row })),
          };
        },
        release() { calls.push({ release: true }); },
      };
    },
  };
}

test("exports all Storage metadata tables in a read-only repeatable-read transaction", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-meta-"));
  const pool = fixturePool();
  try {
    const result = await exportStorageMetadataSnapshot({
      pool, destination, pageSize: 1,
    });
    assert.deepEqual(result.tableCounts, { buckets: 1, objects: 2, migrations: 1 });
    const snapshot = JSON.parse(await readFile(result.outputPath, "utf8"));
    assert.equal(snapshot.format, "nexora-storage-metadata-v1");
    assert.equal(snapshot.tables.objects.rows[0].owner_id, "user-1");
    assert.deepEqual(snapshot.tables.objects.rows[0].path_tokens, ["a.png"]);
    assert.equal(snapshot.tables.objects.rows[1].is_versioned, false);
    assert.match(pool.calls[0].sql, /REPEATABLE READ READ ONLY/);
    assert.ok(pool.calls.some((call) => call.sql === "COMMIT"));
    assert.ok(pool.calls.some((call) => call.release));
    assert.ok(pool.calls.every((call) => !/INSERT|UPDATE|DELETE|ALTER|DROP|CREATE/i.test(call.sql)));
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});

test("rolls back and writes no metadata file when a table read fails", async () => {
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-meta-fail-"));
  const pool = fixturePool({ failOnObjects: true });
  try {
    await assert.rejects(
      () => exportStorageMetadataSnapshot({ pool, destination }),
      /fixture failure/,
    );
    assert.ok(pool.calls.some((call) => call.sql === "ROLLBACK"));
    await assert.rejects(
      () => readFile(path.join(destination, "nexora-storage-metadata.json")),
      /ENOENT/,
    );
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});

test("rejects an invalid pool and row limits", async () => {
  await assert.rejects(
    () => exportStorageMetadataSnapshot({ pool: {}, destination: "/tmp" }),
    /PostgreSQL pool/,
  );
  const destination = await mkdtemp(path.join(os.tmpdir(), "nexora-storage-meta-limit-"));
  try {
    await assert.rejects(
      () => exportStorageMetadataSnapshot({
        pool: fixturePool(), destination, pageSize: 0,
      }),
      /configuration/,
    );
  } finally {
    await rm(destination, { recursive: true, force: true });
  }
});
