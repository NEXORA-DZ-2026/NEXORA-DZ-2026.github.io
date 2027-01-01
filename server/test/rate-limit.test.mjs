import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../core/rate-limit.mjs";

test("rate limiter permits the configured request count then blocks", () => {
  let timestamp = 1_000;
  const limiter = createRateLimiter({
    windowMs: 10_000,
    maxRequests: 2,
    now: () => timestamp,
  });

  assert.equal(limiter.check("client-a").allowed, true);
  assert.equal(limiter.check("client-a").allowed, true);
  const blocked = limiter.check("client-a");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 10);
});

test("rate limiter resets expired windows and isolates keys", () => {
  let timestamp = 1_000;
  const limiter = createRateLimiter({
    windowMs: 1_000,
    maxRequests: 1,
    now: () => timestamp,
  });

  assert.equal(limiter.check("client-a").allowed, true);
  assert.equal(limiter.check("client-b").allowed, true);
  assert.equal(limiter.check("client-a").allowed, false);
  timestamp = 2_000;
  assert.equal(limiter.check("client-a").allowed, true);
});

test("rate limiter bounds memory and fails closed when full", () => {
  const limiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
    maxEntries: 1,
    now: () => 1_000,
  });

  assert.equal(limiter.check("client-a").allowed, true);
  const blocked = limiter.check("client-b");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 1);
});

test("rate limiter validates keys and configuration", () => {
  assert.throws(() => createRateLimiter({ maxRequests: 0 }), TypeError);
  const limiter = createRateLimiter();
  assert.throws(() => limiter.check(""), TypeError);
});
