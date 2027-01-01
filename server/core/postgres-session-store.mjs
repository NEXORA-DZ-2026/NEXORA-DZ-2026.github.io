const HASH_PATTERN = /^[a-f0-9]{64}$/;

function assertHash(value, label) {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    throw new TypeError(`${label} must be a SHA-256 hex digest`);
  }
}

function asDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Invalid timestamp");
  return date;
}

async function inTransaction(pool, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* preserve original error */ }
    throw error;
  } finally {
    client.release();
  }
}

export function createPostgresSessionStore(pool) {
  if (!pool || typeof pool.connect !== "function") {
    throw new TypeError("A pg-compatible pool with connect() is required");
  }

  async function create({ session, access, refresh }) {
    assertHash(access.tokenHash, "access.tokenHash");
    assertHash(refresh.tokenHash, "refresh.tokenHash");
    if (refresh.tokenHash !== session.currentRefreshHash) {
      throw new TypeError("Session current refresh hash does not match");
    }

    await inTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO nexora_core.sessions
          (id, family_id, subject, tenant_id, roles, created_at, expires_at, current_refresh_hash)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`,
        [session.id, session.familyId, session.subject, session.tenantId,
          JSON.stringify(session.roles), asDate(session.createdAt),
          asDate(session.expiresAt), session.currentRefreshHash],
      );
      await client.query(
        `INSERT INTO nexora_core.access_tokens (token_hash, session_id, expires_at)
         VALUES ($1,$2,$3)`,
        [access.tokenHash, session.id, asDate(access.expiresAt)],
      );
      await client.query(
        `INSERT INTO nexora_core.refresh_tokens
          (token_hash, session_id, family_id, expires_at, state, created_at)
         VALUES ($1,$2,$3,$4,'active',$5)`,
        [refresh.tokenHash, session.id, session.familyId,
          asDate(refresh.expiresAt), asDate(session.createdAt)],
      );
    });
  }

  async function authenticateAccess(tokenHash, now = new Date()) {
    assertHash(tokenHash, "tokenHash");
    const result = await pool.query(
      `SELECT s.id, s.subject, s.tenant_id, s.roles
         FROM nexora_core.access_tokens a
         JOIN nexora_core.sessions s ON s.id = a.session_id
        WHERE a.token_hash = $1
          AND a.revoked_at IS NULL
          AND a.expires_at > $2
          AND s.revoked_at IS NULL
          AND s.expires_at > $2`,
      [tokenHash, asDate(now)],
    );
    const row = result.rows?.[0];
    if (!row) return null;
    return Object.freeze({
      sessionId: row.id,
      subject: row.subject,
      tenantId: row.tenant_id,
      roles: Object.freeze(Array.isArray(row.roles) ? [...row.roles] : []),
    });
  }

  async function rotateRefresh({
    oldTokenHash,
    now = new Date(),
    access,
    refresh,
  }) {
    assertHash(oldTokenHash, "oldTokenHash");
    assertHash(access.tokenHash, "access.tokenHash");
    assertHash(refresh.tokenHash, "refresh.tokenHash");
    const timestamp = asDate(now);

    return inTransaction(pool, async (client) => {
      const selected = await client.query(
        `SELECT r.session_id, r.family_id, r.expires_at, r.state,
                s.subject, s.tenant_id, s.roles, s.expires_at AS session_expires_at,
                s.revoked_at, s.current_refresh_hash
           FROM nexora_core.refresh_tokens r
           JOIN nexora_core.sessions s ON s.id = r.session_id
          WHERE r.token_hash = $1
          FOR UPDATE OF r, s`,
        [oldTokenHash],
      );
      const row = selected.rows?.[0];
      if (!row) return { ok: false, reason: "invalid_refresh_token" };

      if (row.state !== "active") {
        if (row.state === "consumed") {
          await client.query(
            `UPDATE nexora_core.sessions SET revoked_at = COALESCE(revoked_at, $2)
              WHERE family_id = $1`,
            [row.family_id, timestamp],
          );
          await client.query(
            `UPDATE nexora_core.access_tokens a SET revoked_at = COALESCE(a.revoked_at, $2)
              FROM nexora_core.sessions s
             WHERE a.session_id = s.id AND s.family_id = $1`,
            [row.family_id, timestamp],
          );
          await client.query(
            `UPDATE nexora_core.refresh_tokens SET state = 'revoked'
              WHERE family_id = $1 AND state <> 'revoked'`,
            [row.family_id],
          );
        }
        return { ok: false, reason: "invalid_refresh_token" };
      }

      if (new Date(row.expires_at) <= timestamp ||
          new Date(row.session_expires_at) <= timestamp ||
          row.revoked_at || row.current_refresh_hash !== oldTokenHash) {
        await client.query(
          `UPDATE nexora_core.sessions SET revoked_at = COALESCE(revoked_at, $2)
            WHERE id = $1`,
          [row.session_id, timestamp],
        );
        return { ok: false, reason: "invalid_refresh_token" };
      }

      await client.query(
        `UPDATE nexora_core.refresh_tokens SET state = 'consumed'
          WHERE token_hash = $1 AND state = 'active'`,
        [oldTokenHash],
      );
      await client.query(
        `UPDATE nexora_core.access_tokens SET revoked_at = COALESCE(revoked_at, $2)
          WHERE session_id = $1 AND revoked_at IS NULL`,
        [row.session_id, timestamp],
      );
      await client.query(
        `INSERT INTO nexora_core.access_tokens (token_hash, session_id, expires_at)
         VALUES ($1,$2,$3)`,
        [access.tokenHash, row.session_id, asDate(access.expiresAt)],
      );
      await client.query(
        `INSERT INTO nexora_core.refresh_tokens
          (token_hash, session_id, family_id, expires_at, state, created_at)
         VALUES ($1,$2,$3,$4,'active',$5)`,
        [refresh.tokenHash, row.session_id, row.family_id,
          asDate(refresh.expiresAt), timestamp],
      );
      await client.query(
        `UPDATE nexora_core.sessions SET current_refresh_hash = $2
          WHERE id = $1`,
        [row.session_id, refresh.tokenHash],
      );

      return {
        ok: true,
        principal: Object.freeze({
          sessionId: row.session_id,
          subject: row.subject,
          tenantId: row.tenant_id,
          roles: Object.freeze(Array.isArray(row.roles) ? [...row.roles] : []),
        }),
        sessionExpiresAt: row.session_expires_at,
      };
    });
  }

  async function revokeSession(sessionId, now = new Date()) {
    const timestamp = asDate(now);
    return inTransaction(pool, async (client) => {
      const result = await client.query(
        `UPDATE nexora_core.sessions SET revoked_at = COALESCE(revoked_at, $2)
          WHERE id = $1 AND revoked_at IS NULL`,
        [sessionId, timestamp],
      );
      await client.query(
        `UPDATE nexora_core.access_tokens SET revoked_at = COALESCE(revoked_at, $2)
          WHERE session_id = $1`,
        [sessionId, timestamp],
      );
      await client.query(
        `UPDATE nexora_core.refresh_tokens SET state = 'revoked'
          WHERE session_id = $1 AND state <> 'revoked'`,
        [sessionId],
      );
      return (result.rowCount ?? 0) > 0;
    });
  }

  return Object.freeze({ create, authenticateAccess, rotateRefresh, revokeSession });
}
