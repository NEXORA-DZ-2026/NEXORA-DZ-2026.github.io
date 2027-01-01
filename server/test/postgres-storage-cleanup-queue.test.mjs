import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresStorageCleanupQueue } from "../core/postgres-storage-cleanup-queue.mjs";

function fakePool() {
  const calls = [];
  const rows = new Map();
  return {
    calls, rows,
    async connect() { return { release() {} }; },
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.startsWith("INSERT")) {
        const [id,key,bucket,objectPath,sourceType,sourceId,maxAttempts]=values;
        let row=rows.get(key);
        if (!row) {
          row={id,bucket,object_path:objectPath,source_type:sourceType,source_id:sourceId,state:"pending",attempts:0,max_attempts:maxAttempts};
          rows.set(key,row);
        }
        return {rows:[row]};
      }
      if (sql.includes("WITH candidates")) return {rows:[]};
      if (sql.includes("SET state = 'completed'")) return {rows:[{id:values[0],state:"completed"}]};
      if (sql.includes("SET state = CASE")) return {rows:[{id:values[0],state:"pending",attempts:1,available_at:new Date("2027-01-01T00:00:02Z")}]};
      throw new Error("Unexpected SQL in fixture");
    },
  };
}

test("queues an allowlisted object path and uses an idempotency key", async () => {
  const pool=fakePool();
  const queue=createPostgresStorageCleanupQueue(pool);
  const args={tx:pool,bucket:"nexora-stories",objectPath:"user-1/posts/pic.png",sourceType:"post",sourceId:"post-1"};
  const first=await queue.enqueue(args);
  const second=await queue.enqueue(args);
  assert.equal(first.id,second.id);
  assert.equal(pool.calls.length,2);
  assert.match(pool.calls[0].sql,/ON CONFLICT \(idempotency_key\)/);
  assert.equal(pool.calls[0].values[2],"nexora-stories");
});

test("rejects traversal, unsupported buckets, and unknown source types", async () => {
  const pool=fakePool();
  const queue=createPostgresStorageCleanupQueue(pool);
  await assert.rejects(()=>queue.enqueue({bucket:"nexora-stories",objectPath:"a/b",sourceType:"post",sourceId:"1"}),/transaction-bound/);
  await assert.rejects(()=>queue.enqueue({tx:pool,bucket:"nexora-stories",objectPath:"../secret",sourceType:"post",sourceId:"1"}),/Unsafe/);
  await assert.rejects(()=>queue.enqueue({tx:pool,bucket:"unknown",objectPath:"a/b",sourceType:"post",sourceId:"1"}),/Unsupported Storage bucket/);
  await assert.rejects(()=>queue.enqueue({tx:pool,bucket:"nexora-stories",objectPath:"a/b",sourceType:"unknown",sourceId:"1"}),/Unsupported cleanup source/);
});

test("claims with bounded concurrency and lease-based SQL", async () => {
  const pool=fakePool();
  const queue=createPostgresStorageCleanupQueue(pool,{leaseSeconds:45});
  assert.deepEqual(await queue.claim({limit:3}),[]);
  assert.match(pool.calls[0].sql,/FOR UPDATE SKIP LOCKED/);
  assert.match(pool.calls[0].sql,/lease_until/);
  assert.match(pool.calls[0].sql,/lease_expired_max_attempts/);
  assert.match(pool.calls[0].sql,/attempts >= max_attempts/);
  assert.equal(pool.calls[0].values[1],3);
  assert.equal(pool.calls[0].values[2],45);
});

test("completes only a processing job and retries failures with capped backoff", async () => {
  const pool=fakePool();
  const queue=createPostgresStorageCleanupQueue(pool);
  assert.deepEqual(await queue.complete("job-1"),{id:"job-1",state:"completed"});
  const failed=await queue.fail("job-2","storage_timeout");
  assert.equal(failed.state,"pending");
  assert.match(pool.calls[1].sql,/LEAST\(3600/);
  await assert.rejects(()=>queue.fail("job-3","raw error with secrets"),/error code/);
});

test("bounds claim and lease settings", () => {
  assert.throws(()=>createPostgresStorageCleanupQueue(fakePool(),{leaseSeconds:0}),/leaseSeconds/);
  assert.throws(()=>createPostgresStorageCleanupQueue(fakePool(),{maxAttempts:99}),/maxAttempts/);
});
