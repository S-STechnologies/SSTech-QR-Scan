import { createClient } from '@libsql/client';
import {
  DB_PATH,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USERNAME,
  TURSO_AUTH_TOKEN,
  TURSO_DATABASE_URL,
} from './config.js';
import { hashPassword } from './utils/crypto.js';

export const isTurso = Boolean(TURSO_DATABASE_URL);

export const db = createClient(
  isTurso
    ? {
        url: TURSO_DATABASE_URL,
        authToken: TURSO_AUTH_TOKEN || undefined,
      }
    : {
        url: `file:${DB_PATH.replace(/\\/g, '/')}`,
      }
);

export async function queryAll(sql, args = [], executor = db) {
  const res = await executor.execute({ sql, args });
  return res.rows;
}

export async function queryGet(sql, args = [], executor = db) {
  const res = await executor.execute({ sql, args });
  return res.rows[0] || null;
}

export async function execute(sql, args = [], executor = db) {
  return executor.execute({ sql, args });
}

export async function runTransaction(fn) {
  const tx = await db.transaction('write');
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export async function initDatabase() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS asset_sequences (
      prefix TEXT PRIMARY KEY,
      last_number INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id TEXT NOT NULL UNIQUE,
      brand_name TEXT NOT NULL,
      model_name TEXT NOT NULL,
      category TEXT NOT NULL,
      model_number TEXT DEFAULT '',
      serial_number TEXT DEFAULT '',
      condition TEXT NOT NULL DEFAULT 'New',
      warranty_period TEXT DEFAULT '',
      warranty_status TEXT NOT NULL DEFAULT 'Pending',
      purchase_price REAL,
      purchase_date TEXT,
      delivery_date TEXT,
      warranty_start_date TEXT,
      warranty_end_date TEXT,
      delivery_address TEXT DEFAULT '',
      qr_token_hash TEXT UNIQUE,
      qr_token_ref TEXT DEFAULT '',
      qr_encrypted_token TEXT DEFAULT '',
      qr_status TEXT NOT NULL DEFAULT 'Active',
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE TABLE IF NOT EXISTS qr_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      token_ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Revoked')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT,
      FOREIGN KEY (item_id) REFERENCES inventory_items(id)
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_qr_single_active ON qr_tokens(item_id) WHERE status = 'Active'`,
    `CREATE INDEX IF NOT EXISTS idx_items_asset_id ON inventory_items(asset_id)`,
    `CREATE INDEX IF NOT EXISTS idx_items_brand ON inventory_items(brand_name)`,
    `CREATE INDEX IF NOT EXISTS idx_items_category ON inventory_items(category)`,
    `CREATE INDEX IF NOT EXISTS idx_items_warranty ON inventory_items(warranty_status)`,
    `CREATE INDEX IF NOT EXISTS idx_items_deleted ON inventory_items(is_deleted)`,
    `CREATE INDEX IF NOT EXISTS idx_qr_tokens_hash ON qr_tokens(token_hash)`,
  ];

  for (const sql of statements) {
    await db.execute(sql);
  }

  // Additive migrations for existing databases
  const tableInfo = await db.execute('PRAGMA table_info(inventory_items)');
  const cols = tableInfo.rows.map((c) => c.name);
  if (!cols.includes('condition')) {
    await db.execute("ALTER TABLE inventory_items ADD COLUMN condition TEXT NOT NULL DEFAULT 'New'");
  }
  if (!cols.includes('warranty_period')) {
    await db.execute("ALTER TABLE inventory_items ADD COLUMN warranty_period TEXT DEFAULT ''");
  }

  // Ensure default admin user exists
  const existingAdmin = await queryGet('SELECT id FROM users WHERE username = ?', [
    DEFAULT_ADMIN_USERNAME,
  ]);
  if (!existingAdmin) {
    await execute(
      'INSERT INTO users (username, name, password_hash, role) VALUES (?, ?, ?, ?)',
      [
        DEFAULT_ADMIN_USERNAME,
        'SSTECHnologies Admin',
        hashPassword(DEFAULT_ADMIN_PASSWORD),
        'admin',
      ]
    );
  }
}

export async function generateNextAssetId(executor = db) {
  await execute(
    "INSERT OR IGNORE INTO asset_sequences (prefix, last_number) VALUES ('SST', 0)",
    [],
    executor
  );
  await execute(
    "UPDATE asset_sequences SET last_number = last_number + 1 WHERE prefix = 'SST'",
    [],
    executor
  );
  const row = await queryGet(
    "SELECT last_number FROM asset_sequences WHERE prefix = 'SST'",
    [],
    executor
  );
  return `SST-${String(row.last_number).padStart(6, '0')}`;
}
