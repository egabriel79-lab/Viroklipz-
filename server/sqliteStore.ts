import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';

export interface AuthOtpRecord {
  id: string;
  userId: string | null;
  email: string;
  purpose: 'verify_email' | 'reset_password';
  codeHash: string;
  attempts: number;
  expiresAt: string;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  keysJson: string;
  createdAt: string;
}

export class ViroSqliteStore {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbPath = path.resolve(dataDir, 'viroklipz.db');
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        handle TEXT NOT NULL UNIQUE,
        is_minor INTEGER NOT NULL DEFAULT 0,
        is_suspended INTEGER NOT NULL DEFAULT 0,
        is_admin INTEGER NOT NULL DEFAULT 0,
        guardian_verified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_users_handle ON users(handle);
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

      CREATE TABLE IF NOT EXISTS videos (
        id TEXT PRIMARY KEY,
        creator_id TEXT NOT NULL,
        category TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_videos_creator ON videos(creator_id);
      CREATE INDEX IF NOT EXISTS idx_videos_created ON videos(created_at DESC);

      CREATE TABLE IF NOT EXISTS kv_collections (
        collection_name TEXT PRIMARY KEY,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS withdrawals (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id);
      CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status);

      CREATE TABLE IF NOT EXISTS auth_otp_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        email TEXT NOT NULL,
        purpose TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_otp_email_purpose ON auth_otp_tokens(email, purpose);

      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        endpoint TEXT NOT NULL UNIQUE,
        keys_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);

      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  public isWalEnabled(): boolean {
    try {
      const row = this.db.prepare('PRAGMA journal_mode').get() as { journal_mode?: string } | undefined;
      return String(row?.journal_mode || '').toLowerCase() === 'wal';
    } catch {
      return false;
    }
  }

  public getMeta(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row ? row.value : null;
  }

  public setMeta(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value);
  }

  public hasAnyData(): boolean {
    const userCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }
    ).cnt;
    if (userCount > 0) return true;
    const colCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM kv_collections').get() as { cnt: number }
    ).cnt;
    return colCount > 0;
  }

  public loadSnapshot<T extends {
    users: Array<{
      id: string;
      email: string;
      handle: string;
      isMinorAccount?: boolean;
      isSuspended?: boolean;
      isAdmin?: boolean;
      guardianVerified?: boolean;
      createdAt: string;
    }>;
    videos: Array<{ id: string; creatorId: string; category: string; createdAt: string }>;
    withdrawals?: Array<{ id: string; userId: string; status: string; createdAt: string }>;
  }>(legacyJsonPath: string, emptyFactory: () => T): T {
    if (!this.hasAnyData() && fs.existsSync(legacyJsonPath)) {
      try {
        const raw = fs.readFileSync(legacyJsonPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<T>;
        const base = emptyFactory();
        const merged = { ...base, ...parsed } as T;
        this.saveSnapshot(merged);
        return merged;
      } catch {
        // ignore broken legacy json
      }
    }

    const base = emptyFactory();
    const userRows = this.db.prepare('SELECT data_json FROM users').all() as Array<{
      data_json: string;
    }>;
    base.users = userRows
      .map((r) => {
        try {
          return JSON.parse(r.data_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    const videoRows = this.db
      .prepare('SELECT data_json FROM videos ORDER BY created_at DESC')
      .all() as Array<{ data_json: string }>;
    base.videos = videoRows
      .map((r) => {
        try {
          return JSON.parse(r.data_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    const withdrawalRows = this.db
      .prepare('SELECT data_json FROM withdrawals ORDER BY created_at DESC')
      .all() as Array<{ data_json: string }>;
    base.withdrawals = withdrawalRows
      .map((r) => {
        try {
          return JSON.parse(r.data_json);
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    const collectionRows = this.db
      .prepare('SELECT collection_name, data_json FROM kv_collections')
      .all() as Array<{ collection_name: string; data_json: string }>;
    for (const row of collectionRows) {
      try {
        (base as Record<string, unknown>)[row.collection_name] = JSON.parse(row.data_json);
      } catch {
        // keep default empty array
      }
    }

    return base;
  }

  public saveSnapshot<T extends {
    users: Array<{
      id: string;
      email: string;
      handle: string;
      isMinorAccount?: boolean;
      isSuspended?: boolean;
      isAdmin?: boolean;
      guardianVerified?: boolean;
      createdAt: string;
    }>;
    videos: Array<{ id: string; creatorId: string; category: string; createdAt: string }>;
    withdrawals?: Array<{ id: string; userId: string; status: string; createdAt: string }>;
  }>(snapshot: T): void {
    const nowIso = new Date().toISOString();
    const insertUser = this.db.prepare(`
      INSERT INTO users (id, email, handle, is_minor, is_suspended, is_admin, guardian_verified, created_at, data_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertVideo = this.db.prepare(`
      INSERT INTO videos (id, creator_id, category, created_at, data_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertWithdrawal = this.db.prepare(`
      INSERT INTO withdrawals (id, user_id, status, created_at, data_json)
      VALUES (?, ?, ?, ?, ?)
    `);
    const upsertCollection = this.db.prepare(`
      INSERT INTO kv_collections (collection_name, data_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(collection_name) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at
    `);

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec('DELETE FROM users');
      for (const u of snapshot.users) {
        insertUser.run(
          u.id,
          u.email.toLowerCase(),
          u.handle.toLowerCase(),
          u.isMinorAccount ? 1 : 0,
          u.isSuspended ? 1 : 0,
          u.isAdmin ? 1 : 0,
          u.guardianVerified ? 1 : 0,
          u.createdAt,
          JSON.stringify(u)
        );
      }

      this.db.exec('DELETE FROM videos');
      for (const v of snapshot.videos) {
        insertVideo.run(v.id, v.creatorId, v.category || 'general', v.createdAt, JSON.stringify(v));
      }

      this.db.exec('DELETE FROM withdrawals');
      for (const w of snapshot.withdrawals || []) {
        insertWithdrawal.run(w.id, w.userId, w.status, w.createdAt, JSON.stringify(w));
      }

      const collectionKeys = [
        'follows',
        'likes',
        'saves',
        'downloads',
        'comments',
        'liveStreams',
        'notifications',
        'communityMessages',
        'directMessages',
        'walletTransactions',
        'battleInvites',
        'liveReports',
        'supportTickets',
      ];
      for (const key of collectionKeys) {
        const value = (snapshot as Record<string, unknown>)[key];
        upsertCollection.run(key, JSON.stringify(Array.isArray(value) ? value : []), nowIso);
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public createOtpToken(record: AuthOtpRecord): void {
    this.db
      .prepare('DELETE FROM auth_otp_tokens WHERE email = ? AND purpose = ?')
      .run(record.email.toLowerCase(), record.purpose);
    this.db
      .prepare(
        `INSERT INTO auth_otp_tokens (id, user_id, email, purpose, code_hash, attempts, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.userId,
        record.email.toLowerCase(),
        record.purpose,
        record.codeHash,
        record.attempts,
        record.expiresAt,
        record.createdAt
      );
  }

  public getLatestOtpToken(
    email: string,
    purpose: 'verify_email' | 'reset_password'
  ): AuthOtpRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, user_id, email, purpose, code_hash, attempts, expires_at, created_at
         FROM auth_otp_tokens WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(email.toLowerCase(), purpose) as
      | {
          id: string;
          user_id: string | null;
          email: string;
          purpose: 'verify_email' | 'reset_password';
          code_hash: string;
          attempts: number;
          expires_at: string;
          created_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      email: row.email,
      purpose: row.purpose,
      codeHash: row.code_hash,
      attempts: row.attempts,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    };
  }

  public incrementOtpAttempts(id: string): void {
    this.db.prepare('UPDATE auth_otp_tokens SET attempts = attempts + 1 WHERE id = ?').run(id);
  }

  public deleteOtpToken(id: string): void {
    this.db.prepare('DELETE FROM auth_otp_tokens WHERE id = ?').run(id);
  }

  public upsertPushSubscription(userId: string, endpoint: string, keysJson: string): void {
    const nowIso = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO push_subscriptions (id, user_id, endpoint, keys_json, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, keys_json = excluded.keys_json`
      )
      .run(crypto.randomUUID(), userId, endpoint, keysJson, nowIso);
  }

  public deletePushSubscription(userId: string, endpoint?: string): void {
    if (endpoint) {
      this.db
        .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?')
        .run(userId, endpoint);
    } else {
      this.db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').run(userId);
    }
  }

  public deletePushSubscriptionByEndpoint(endpoint: string): void {
    this.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  }

  public getPushSubscriptionsForUser(userId: string): PushSubscriptionRecord[] {
    const rows = this.db
      .prepare(
        'SELECT id, user_id, endpoint, keys_json, created_at FROM push_subscriptions WHERE user_id = ?'
      )
      .all(userId) as Array<{
      id: string;
      user_id: string;
      endpoint: string;
      keys_json: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      endpoint: r.endpoint,
      keysJson: r.keys_json,
      createdAt: r.created_at,
    }));
  }

  public close(): void {
    try {
      this.db.close();
    } catch {
      // ignore close error
    }
  }
}
