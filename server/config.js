import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IS_VERCEL = Boolean(process.env.VERCEL);
export const DATA_DIR = IS_VERCEL ? '/tmp/sstech-data' : path.join(__dirname, 'data');
export const DB_PATH = path.join(DATA_DIR, 'sst_simple_inventory.db');
const SECRET_FILE = path.join(DATA_DIR, '.app_secret');

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {
    // ignore read-only filesystem errors in serverless environments
  }
}

function loadOrCreateSecret() {
  if (process.env.APP_SECRET && process.env.APP_SECRET.length >= 32) {
    return process.env.APP_SECRET;
  }
  if (IS_VERCEL && process.env.TURSO_AUTH_TOKEN) {
    // Stable secret across serverless cold starts if APP_SECRET is not explicitly set
    return crypto
      .createHash('sha256')
      .update(`sstech-app-secret:${process.env.TURSO_AUTH_TOKEN}`)
      .digest('hex');
  }
  ensureDataDir();
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(48).toString('hex');
  }
}

export const PORT = Number(process.env.PORT) || 5000;
export const APP_SECRET = loadOrCreateSecret();
export const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || '';
export const DEFAULT_ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'SSTech';
export const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'SSTECH';
export const TURSO_DATABASE_URL = process.env.TURSO_DATABASE_URL || '';
export const TURSO_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN || '';
