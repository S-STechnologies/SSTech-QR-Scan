import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, DEFAULT_ADMIN_PASSWORD, DEFAULT_ADMIN_USERNAME } from './config.js';
import { hashPassword } from './utils/crypto.js';

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS asset_sequences (
      prefix TEXT PRIMARY KEY,
      last_number INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id TEXT NOT NULL UNIQUE,
      brand_name TEXT NOT NULL,
      model_name TEXT NOT NULL,
      category TEXT NOT NULL,
      model_number TEXT DEFAULT '',
      serial_number TEXT DEFAULT '',
      condition TEXT NOT NULL DEFAULT 'New',
      warranty_status TEXT NOT NULL DEFAULT 'Unknown',
      purchase_price REAL,
      purchase_date TEXT,
      delivery_date TEXT,
      warranty_period TEXT DEFAULT '',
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
    );

    CREATE TABLE IF NOT EXISTS qr_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      token_ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Revoked')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT,
      FOREIGN KEY (item_id) REFERENCES inventory_items(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_qr_single_active
      ON qr_tokens(item_id)
      WHERE status = 'Active';

    CREATE INDEX IF NOT EXISTS idx_items_asset_id ON inventory_items(asset_id);
    CREATE INDEX IF NOT EXISTS idx_items_brand ON inventory_items(brand_name);
    CREATE INDEX IF NOT EXISTS idx_items_category ON inventory_items(category);
    CREATE INDEX IF NOT EXISTS idx_items_warranty ON inventory_items(warranty_status);
    CREATE INDEX IF NOT EXISTS idx_items_deleted ON inventory_items(is_deleted);
    CREATE INDEX IF NOT EXISTS idx_qr_tokens_hash ON qr_tokens(token_hash);
  `);

  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE username = ?')
    .get(DEFAULT_ADMIN_USERNAME);

  // Additive migrations for existing databases
  const cols = db.prepare('PRAGMA table_info(inventory_items)').all().map((c) => c.name);
  if (!cols.includes('condition')) {
    db.exec("ALTER TABLE inventory_items ADD COLUMN condition TEXT NOT NULL DEFAULT 'New'");
  }
  if (!cols.includes('warranty_period')) {
    db.exec("ALTER TABLE inventory_items ADD COLUMN warranty_period TEXT DEFAULT ''");
  }

  if (!existingAdmin) {
    db.prepare(
      'INSERT INTO users (username, name, password_hash, role) VALUES (?, ?, ?, ?)'
    ).run(
      DEFAULT_ADMIN_USERNAME,
      'SSTECHnologies Admin',
      hashPassword(DEFAULT_ADMIN_PASSWORD),
      'admin'
    );
  }
}

export function runTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export function generateNextAssetId() {
  db.prepare(
    "INSERT OR IGNORE INTO asset_sequences (prefix, last_number) VALUES ('SST', 0)"
  ).run();
  db.prepare(
    "UPDATE asset_sequences SET last_number = last_number + 1 WHERE prefix = 'SST'"
  ).run();
  const row = db
    .prepare("SELECT last_number FROM asset_sequences WHERE prefix = 'SST'")
    .get();
  return `SST-${String(row.last_number).padStart(6, '0')}`;
}

