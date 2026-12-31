import express from 'express';
import rateLimit from 'express-rate-limit';
import { PUBLIC_BASE_URL } from '../config.js';
import { db, generateNextAssetId, runTransaction } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  decryptQrToken,
  encryptQrToken,
  generateQrToken,
  hashQrToken,
  qrFingerprint,
} from '../utils/crypto.js';
import { formatDDMMYYYY, normalizeDate } from '../utils/dates.js';

const router = express.Router();

export const ALLOWED_CATEGORIES = [
  'Laptop',
  'Battery',
  'SSD',
  'HDD',
  'RAM',
  'Monitor',
  'Desktop',
  'Keyboard',
  'Mouse',
  'Other',
];

export const ALLOWED_WARRANTY_STATUSES = [
  'Active',
  'Expired',
  'No Warranty',
  'Unknown',
];

export const ALLOWED_CONDITIONS = [
  'New',
  'Return',
  'Expired',
  'Refurbished',
];

const scanLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many scan requests. Please wait a moment and try again.' },
});

function buildScanUrl(req, rawToken) {
  if (PUBLIC_BASE_URL) {
    return `${PUBLIC_BASE_URL.replace(/\/+$/, '')}/scan/${rawToken}`;
  }
  const origin = req.headers.origin;
  if (origin) return `${origin.replace(/\/+$/, '')}/scan/${rawToken}`;
  return `${req.protocol}://${req.get('host')}/scan/${rawToken}`;
}

function formatItem(row, req, { includePrivate = true, includeToken = true } = {}) {
  if (!row) return null;

  const base = {
    id: row.id,
    asset_id: row.asset_id,
    brand_name: row.brand_name,
    model_name: row.model_name,
    category: row.category,
  };

  if (!includePrivate) {
    // Public QR scan response: ONLY approved basic information
    return base;
  }

  let qrToken = null;
  let scanUrl = null;
  if (includeToken && row.qr_encrypted_token && row.qr_status === 'Active' && !row.is_deleted) {
    try {
      qrToken = decryptQrToken(row.qr_encrypted_token);
      scanUrl = buildScanUrl(req, qrToken);
    } catch {
      qrToken = null;
      scanUrl = null;
    }
  }

  return {
    ...base,
    model_number: row.model_number || '',
    serial_number: row.serial_number || '',
    condition: row.condition || 'New',
    warranty_status: row.warranty_status || 'Unknown',
    purchase_price: row.purchase_price !== null && row.purchase_price !== undefined ? Number(row.purchase_price) : null,
    purchase_date: row.purchase_date || '',
    purchase_date_display: formatDDMMYYYY(row.purchase_date),
    delivery_date: row.delivery_date || '',
    delivery_date_display: formatDDMMYYYY(row.delivery_date),
    warranty_start_date: row.warranty_start_date || '',
    warranty_start_date_display: formatDDMMYYYY(row.warranty_start_date),
    warranty_end_date: row.warranty_end_date || '',
    warranty_end_date_display: formatDDMMYYYY(row.warranty_end_date),
    delivery_address: row.delivery_address || '',
    qr_status: row.is_deleted ? 'Revoked' : row.qr_status,
    qr_token_ref: row.qr_token_ref || '',
    qr_token: qrToken,
    scan_url: scanUrl,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function validateItemPayload(body) {
  const brandName = String(body.brand_name || '').trim();
  const modelName = String(body.model_name || '').trim();
  const category = String(body.category || '').trim();
  const condition = String(body.condition || 'New').trim();
  const warrantyStatus = String(body.warranty_status || 'Unknown').trim();

  if (!brandName) return { error: 'Brand Name is required.' };
  if (!modelName) return { error: 'Model Name is required.' };
  if (!category || !ALLOWED_CATEGORIES.includes(category)) {
    return { error: `Category is required and must be one of: ${ALLOWED_CATEGORIES.join(', ')}.` };
  }
  if (!ALLOWED_CONDITIONS.includes(condition)) {
    return { error: `Condition must be one of: ${ALLOWED_CONDITIONS.join(', ')}.` };
  }
  if (!ALLOWED_WARRANTY_STATUSES.includes(warrantyStatus)) {
    return {
      error: `Warranty Status must be one of: ${ALLOWED_WARRANTY_STATUSES.join(', ')}.`,
    };
  }

  let purchasePrice = null;
  if (body.purchase_price !== null && body.purchase_price !== undefined && String(body.purchase_price).trim() !== '') {
    const parsed = Number(String(body.purchase_price).replace(/[₹,\s]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { error: 'Purchase Price must be a valid non-negative number.' };
    }
    purchasePrice = Math.round(parsed * 100) / 100;
  }

  // Independent optional dates (never copied across each other!)
  const pDate = normalizeDate(body.purchase_date);
  if (pDate.error) return { error: `Purchase Date: ${pDate.error}` };
  const dDate = normalizeDate(body.delivery_date);
  if (dDate.error) return { error: `Delivery Date: ${dDate.error}` };
  const wsDate = normalizeDate(body.warranty_start_date);
  if (wsDate.error) return { error: `Warranty Start Date: ${wsDate.error}` };
  const weDate = normalizeDate(body.warranty_end_date);
  if (weDate.error) return { error: `Warranty End Date: ${weDate.error}` };

  if (wsDate.value && weDate.value && weDate.value < wsDate.value) {
    return { error: 'Warranty End Date cannot be earlier than Warranty Start Date.' };
  }

  return {
    data: {
      brand_name: brandName,
      model_name: modelName,
      category,
      model_number: String(body.model_number || '').trim(),
      serial_number: String(body.serial_number || '').trim(),
      condition,
      warranty_status: warrantyStatus,
      purchase_price: purchasePrice,
      purchase_date: pDate.value,
      delivery_date: dDate.value,
      warranty_start_date: wsDate.value,
      warranty_end_date: weDate.value,
      delivery_address: String(body.delivery_address || '').trim(),
    },
  };
}

// ---------- LIST ITEMS (with search & filters) ----------
router.get('/items', requireAdmin, (req, res) => {
  const { search = '', brand = '', category = '', condition = '', warranty_status = '' } = req.query;
  const clauses = ['is_deleted = 0'];
  const params = [];

  if (String(search).trim()) {
    const like = `%${String(search).trim()}%`;
    clauses.push(
      '(asset_id LIKE ? OR brand_name LIKE ? OR model_name LIKE ? OR model_number LIKE ? OR serial_number LIKE ?)'
    );
    params.push(like, like, like, like, like);
  }
  if (String(brand).trim()) {
    clauses.push('LOWER(brand_name) = LOWER(?)');
    params.push(String(brand).trim());
  }
  if (String(category).trim()) {
    clauses.push('category = ?');
    params.push(String(category).trim());
  }
  if (String(condition).trim()) {
    clauses.push('condition = ?');
    params.push(String(condition).trim());
  }
  if (String(warranty_status).trim()) {
    clauses.push('warranty_status = ?');
    params.push(String(warranty_status).trim());
  }

  const rows = db
    .prepare(`SELECT * FROM inventory_items WHERE ${clauses.join(' AND ')} ORDER BY id DESC`)
    .all(...params);

  const brandRows = db
    .prepare('SELECT DISTINCT brand_name FROM inventory_items WHERE is_deleted = 0 ORDER BY brand_name ASC')
    .all()
    .map((r) => r.brand_name);

  res.json({
    items: rows.map((r) => formatItem(r, req)),
    brands: brandRows,
  });
});

// ---------- GET SINGLE ITEM ----------
router.get('/items/:id', requireAdmin, (req, res) => {
  const row = db
    .prepare('SELECT * FROM inventory_items WHERE id = ? AND is_deleted = 0')
    .get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Item not found.' });
  res.json({ item: formatItem(row, req) });
});

// ---------- CREATE ITEM (auto Asset ID + unique QR) ----------
router.post('/items', requireAdmin, (req, res) => {
  const { data, error } = validateItemPayload(req.body || {});
  if (error) return res.status(400).json({ error });

  const itemId = runTransaction(() => {
    const assetId = generateNextAssetId();
    const rawToken = generateQrToken();
    const tokenHash = hashQrToken(rawToken);
    const tokenRef = qrFingerprint(tokenHash);
    const encrypted = encryptQrToken(rawToken);

    const info = db
      .prepare(`
        INSERT INTO inventory_items (
          asset_id, brand_name, model_name, category, model_number, serial_number,
          condition, warranty_status, purchase_price, purchase_date, delivery_date,
          warranty_start_date, warranty_end_date, delivery_address,
          qr_token_hash, qr_token_ref, qr_encrypted_token, qr_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')
      `)
      .run(
        assetId,
        data.brand_name,
        data.model_name,
        data.category,
        data.model_number,
        data.serial_number,
        data.condition,
        data.warranty_status,
        data.purchase_price,
        data.purchase_date,
        data.delivery_date,
        data.warranty_start_date,
        data.warranty_end_date,
        data.delivery_address,
        tokenHash,
        tokenRef,
        encrypted
      );

    const newId = Number(info.lastInsertRowid);
    db.prepare(
      "INSERT INTO qr_tokens (item_id, token_hash, token_ref, status) VALUES (?, ?, ?, 'Active')"
    ).run(newId, tokenHash, tokenRef);

    return newId;
  });

  const created = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(itemId);
  res.status(201).json({ item: formatItem(created, req) });
});

// ---------- UPDATE ITEM (Asset ID & QR remain unchanged!) ----------
router.put('/items/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM inventory_items WHERE id = ? AND is_deleted = 0')
    .get(id);
  if (!existing) return res.status(404).json({ error: 'Item not found.' });

  const { data, error } = validateItemPayload({ ...existing, ...req.body });
  if (error) return res.status(400).json({ error });

  db.prepare(`
    UPDATE inventory_items SET
      brand_name = ?, model_name = ?, category = ?, model_number = ?, serial_number = ?,
      condition = ?, warranty_status = ?, purchase_price = ?, purchase_date = ?, delivery_date = ?,
      warranty_start_date = ?, warranty_end_date = ?, delivery_address = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    data.brand_name,
    data.model_name,
    data.category,
    data.model_number,
    data.serial_number,
    data.condition,
    data.warranty_status,
    data.purchase_price,
    data.purchase_date,
    data.delivery_date,
    data.warranty_start_date,
    data.warranty_end_date,
    data.delivery_address,
    id
  );

  const updated = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
  res.json({ item: formatItem(updated, req) });
});

// ---------- DELETE / ARCHIVE ITEM (revokes QR immediately!) ----------
router.delete('/items/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT id FROM inventory_items WHERE id = ? AND is_deleted = 0')
    .get(id);
  if (!existing) return res.status(404).json({ error: 'Item not found.' });

  runTransaction(() => {
    db.prepare(
      "UPDATE inventory_items SET is_deleted = 1, deleted_at = datetime('now'), qr_status = 'Revoked', updated_at = datetime('now') WHERE id = ?"
    ).run(id);
    db.prepare(
      "UPDATE qr_tokens SET status = 'Revoked', revoked_at = datetime('now') WHERE item_id = ? AND status = 'Active'"
    ).run(id);
  });

  res.json({ ok: true });
});

// ---------- REGENERATE QR CODE (revokes old token, preserves Asset ID!) ----------
router.post('/items/:id/regenerate-qr', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM inventory_items WHERE id = ? AND is_deleted = 0')
    .get(id);
  if (!existing) return res.status(404).json({ error: 'Item not found.' });

  runTransaction(() => {
    db.prepare(
      "UPDATE qr_tokens SET status = 'Revoked', revoked_at = datetime('now') WHERE item_id = ? AND status = 'Active'"
    ).run(id);

    const rawToken = generateQrToken();
    const tokenHash = hashQrToken(rawToken);
    const tokenRef = qrFingerprint(tokenHash);
    const encrypted = encryptQrToken(rawToken);

    db.prepare(
      "INSERT INTO qr_tokens (item_id, token_hash, token_ref, status) VALUES (?, ?, ?, 'Active')"
    ).run(id, tokenHash, tokenRef);

    db.prepare(
      "UPDATE inventory_items SET qr_token_hash = ?, qr_token_ref = ?, qr_encrypted_token = ?, qr_status = 'Active', updated_at = datetime('now') WHERE id = ?"
    ).run(tokenHash, tokenRef, encrypted, id);
  });

  const updated = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id);
  res.json({
    message: 'QR code regenerated. Previous QR token has been permanently revoked.',
    item: formatItem(updated, req),
  });
});

// ---------- PUBLIC QR RESOLVE ----------
router.post('/scan/resolve', scanLimiter, (req, res) => {
  const raw = String(req.body?.value || '').trim();
  if (!raw) return res.status(400).json({ error: 'Invalid QR code.' });

  let token = raw;
  const m = raw.match(/\/scan\/([A-Za-z0-9_-]+)/);
  if (m) token = m[1];

  const tokenHash = hashQrToken(token);
  const tokenRow = db
    .prepare('SELECT item_id, status FROM qr_tokens WHERE token_hash = ?')
    .get(tokenHash);

  if (!tokenRow) {
    return res.status(404).json({ error: 'Item not found. Invalid QR code.' });
  }

  const item = db
    .prepare('SELECT is_deleted FROM inventory_items WHERE id = ?')
    .get(tokenRow.item_id);
  if (!item) {
    return res.status(404).json({ error: 'Item not found.' });
  }
  if (item.is_deleted) {
    return res.status(410).json({ error: 'This item has been deleted or archived.' });
  }
  if (tokenRow.status !== 'Active') {
    return res.status(410).json({ error: 'This QR code has been revoked and replaced.' });
  }

  res.json({ valid: true, token });
});

// ---------- PUBLIC QR LOOKUP (ONLY Asset ID, Brand, Model, Category!) ----------
router.get('/scan/:token/public', scanLimiter, (req, res) => {
  const rawToken = String(req.params.token || '').trim();
  if (!rawToken || rawToken.length < 16) {
    return res.status(400).json({ error: 'Invalid QR code.' });
  }

  const tokenHash = hashQrToken(rawToken);
  const tokenRow = db
    .prepare('SELECT item_id, status FROM qr_tokens WHERE token_hash = ?')
    .get(tokenHash);

  if (!tokenRow) {
    return res.status(404).json({ error: 'Item not found. Invalid QR code.' });
  }

  const item = db
    .prepare('SELECT * FROM inventory_items WHERE id = ?')
    .get(tokenRow.item_id);

  if (!item) {
    return res.status(404).json({ error: 'Item not found.' });
  }
  if (item.is_deleted) {
    return res.status(410).json({ error: 'This item has been deleted or archived.' });
  }
  if (tokenRow.status !== 'Active') {
    return res.status(410).json({
      error: 'This QR code has been revoked and replaced. Please scan the latest sticker.',
    });
  }

  res.json({ item: formatItem(item, req, { includePrivate: false }) });
});

// ---------- ADMIN QR LOOKUP (Complete private information) ----------
router.get('/scan/:token/details', requireAdmin, (req, res) => {
  const rawToken = String(req.params.token || '').trim();
  const tokenHash = hashQrToken(rawToken);
  const tokenRow = db
    .prepare('SELECT item_id, status FROM qr_tokens WHERE token_hash = ?')
    .get(tokenHash);

  if (!tokenRow) {
    return res.status(404).json({ error: 'Item not found. Invalid QR code.' });
  }

  const item = db
    .prepare('SELECT * FROM inventory_items WHERE id = ?')
    .get(tokenRow.item_id);

  if (!item) {
    return res.status(404).json({ error: 'Item not found.' });
  }
  if (item.is_deleted) {
    return res.status(410).json({ error: 'This item has been deleted or archived.' });
  }
  if (tokenRow.status !== 'Active') {
    return res.status(410).json({ error: 'This QR code has been revoked and replaced.' });
  }

  res.json({ item: formatItem(item, req, { includePrivate: true, includeToken: true }) });
});

export default router;

