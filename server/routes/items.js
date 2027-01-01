import express from 'express';
import rateLimit from 'express-rate-limit';
import { PUBLIC_BASE_URL } from '../config.js';
import { execute, generateNextAssetId, queryAll, queryGet, runTransaction } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  decryptQrToken,
  encryptQrToken,
  generateQrToken,
  hashQrToken,
  qrFingerprint,
} from '../utils/crypto.js';
import { calculateWarranty, formatDDMMYYYY, normalizeDate, WARRANTY_PERIODS } from '../utils/dates.js';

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
  'Printer',
  'Scanner',
  'Router',
  'Other',
];

export const ALLOWED_WARRANTY_STATUSES = [
  'Active',
  'Warranty Expired',
  'Pending',
];

export const ALLOWED_CONDITIONS = [
  'New',
  'Replacement',
  'Refurbish',
  'Old',
  'Return',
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

  const productName = `${row.brand_name || ''} ${row.model_name || ''}`.trim();

  const base = {
    id: Number(row.id),
    asset_id: row.asset_id,
    brand_name: row.brand_name,
    model_name: row.model_name,
    product_name: productName,
    category: row.category,
  };

  if (!includePrivate) {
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

  // Always compute live warranty status & expiry from delivery_date + warranty_period
  const computed = calculateWarranty(row.delivery_date, row.warranty_period);
  const warrantyEndDate = row.warranty_period ? computed.warranty_end_date : (row.warranty_end_date || '');
  const warrantyStatus = row.warranty_period
    ? computed.warranty_status
    : row.delivery_date && row.warranty_end_date
      ? (row.warranty_end_date >= new Date().toISOString().slice(0, 10) ? 'Active' : 'Warranty Expired')
      : 'Pending';

  return {
    ...base,
    model_number: row.model_number || '',
    serial_number: row.serial_number || row.model_number || '',
    condition: row.condition || 'New',
    warranty_period: row.warranty_period || '',
    warranty_status: warrantyStatus,
    purchase_price: row.purchase_price !== null && row.purchase_price !== undefined ? Number(row.purchase_price) : null,
    purchase_date: row.purchase_date || '',
    purchase_date_display: formatDDMMYYYY(row.purchase_date),
    delivery_date: row.delivery_date || '',
    delivery_date_display: formatDDMMYYYY(row.delivery_date),
    warranty_start_date: row.warranty_start_date || row.delivery_date || '',
    warranty_start_date_display: formatDDMMYYYY(row.warranty_start_date || row.delivery_date),
    warranty_end_date: warrantyEndDate || '',
    warranty_end_date_display: formatDDMMYYYY(warrantyEndDate),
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
  const warrantyPeriod = String(body.warranty_period || '').trim();

  if (!brandName) return { error: 'Brand Name is required.' };
  if (!modelName) return { error: 'Model Name is required.' };
  if (!category || !ALLOWED_CATEGORIES.includes(category)) {
    return { error: `Category is required and must be one of: ${ALLOWED_CATEGORIES.join(', ')}.` };
  }
  if (!ALLOWED_CONDITIONS.includes(condition)) {
    return { error: `Condition must be one of: ${ALLOWED_CONDITIONS.join(', ')}.` };
  }
  if (warrantyPeriod && !WARRANTY_PERIODS.includes(warrantyPeriod)) {
    return { error: `Warranty Period must be one of: ${WARRANTY_PERIODS.join(', ')}.` };
  }

  let purchasePrice = null;
  if (body.purchase_price !== null && body.purchase_price !== undefined && String(body.purchase_price).trim() !== '') {
    const parsed = Number(String(body.purchase_price).replace(/[₹,\s]/g, ''));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { error: 'Price must be a valid non-negative number.' };
    }
    purchasePrice = Math.round(parsed * 100) / 100;
  }

  const dDate = normalizeDate(body.delivery_date);
  if (dDate.error) return { error: `Delivery Date: ${dDate.error}` };

  const pDate = normalizeDate(body.purchase_date);
  if (pDate.error) return { error: `Purchase Date: ${pDate.error}` };

  const computed = calculateWarranty(dDate.value, warrantyPeriod);

  const serialOrModel = String(body.serial_number ?? '').trim();
  const modelNumber = String(body.model_number ?? '').trim();

  return {
    data: {
      brand_name: brandName,
      model_name: modelName,
      category,
      model_number: modelNumber,
      serial_number: serialOrModel,
      condition,
      warranty_period: warrantyPeriod,
      warranty_status: computed.warranty_status,
      purchase_price: purchasePrice,
      purchase_date: pDate.value,
      delivery_date: dDate.value,
      warranty_start_date: dDate.value,
      warranty_end_date: computed.warranty_end_date,
      delivery_address: String(body.delivery_address || '').trim(),
    },
  };
}

// ---------- LIST ITEMS (with search & filters) ----------
router.get('/items', requireAdmin, async (req, res, next) => {
  try {
    const {
      search = '',
      brand = '',
      category = '',
      condition = '',
      warranty_status = '',
      newly_added = '',
      ram_mode = '',
    } = req.query;

    const clauses = ['is_deleted = 0'];
    const params = [];

    if (String(search).trim()) {
      const like = `%${String(search).trim()}%`;
      clauses.push(
        "(asset_id LIKE ? OR brand_name LIKE ? OR model_name LIKE ? OR (brand_name || ' ' || model_name) LIKE ? OR model_number LIKE ? OR serial_number LIKE ?)"
      );
      params.push(like, like, like, like, like, like);
    }
    if (String(brand).trim()) {
      clauses.push('LOWER(brand_name) = LOWER(?)');
      params.push(String(brand).trim());
    }
    if (String(category).trim()) {
      clauses.push('category = ?');
      params.push(String(category).trim());
    }
    if (ram_mode === 'only') {
      clauses.push("category = 'RAM'");
    } else if (ram_mode === 'exclude') {
      clauses.push("category != 'RAM'");
    }
    if (String(condition).trim()) {
      clauses.push('condition = ?');
      params.push(String(condition).trim());
    }
    if (newly_added === '1' || newly_added === 'true') {
      clauses.push("created_at >= datetime('now', '-7 days')");
    }

    const rows = await queryAll(
      `SELECT * FROM inventory_items WHERE ${clauses.join(' AND ')} ORDER BY id DESC`,
      params
    );

    let items = rows.map((r) => formatItem(r, req));

    if (String(warranty_status).trim()) {
      const target = String(warranty_status).trim();
      items = items.filter((item) => item.warranty_status === target);
    }

    const brandRows = await queryAll(
      'SELECT DISTINCT brand_name FROM inventory_items WHERE is_deleted = 0 ORDER BY brand_name ASC'
    );

    res.json({
      items,
      brands: brandRows.map((r) => r.brand_name),
    });
  } catch (err) {
    next(err);
  }
});

// ---------- GET SINGLE ITEM ----------
router.get('/items/:id', requireAdmin, async (req, res, next) => {
  try {
    const row = await queryGet(
      'SELECT * FROM inventory_items WHERE id = ? AND is_deleted = 0',
      [Number(req.params.id)]
    );
    if (!row) return res.status(404).json({ error: 'Item not found.' });
    res.json({ item: formatItem(row, req) });
  } catch (err) {
    next(err);
  }
});

// ---------- CREATE ITEM (auto Asset ID + unique QR) ----------
router.post('/items', requireAdmin, async (req, res, next) => {
  try {
    const { data, error } = validateItemPayload(req.body || {});
    if (error) return res.status(400).json({ error });

    const itemId = await runTransaction(async (tx) => {
      const assetId = await generateNextAssetId(tx);
      const rawToken = generateQrToken();
      const tokenHash = hashQrToken(rawToken);
      const tokenRef = qrFingerprint(tokenHash);
      const encrypted = encryptQrToken(rawToken);

      const info = await execute(
        `INSERT INTO inventory_items (
          asset_id, brand_name, model_name, category, model_number, serial_number,
          condition, warranty_period, warranty_status, purchase_price, purchase_date,
          delivery_date, warranty_start_date, warranty_end_date, delivery_address,
          qr_token_hash, qr_token_ref, qr_encrypted_token, qr_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
        [
          assetId,
          data.brand_name,
          data.model_name,
          data.category,
          data.model_number,
          data.serial_number,
          data.condition,
          data.warranty_period,
          data.warranty_status,
          data.purchase_price,
          data.purchase_date,
          data.delivery_date,
          data.warranty_start_date,
          data.warranty_end_date,
          data.delivery_address,
          tokenHash,
          tokenRef,
          encrypted,
        ],
        tx
      );

      const newId = Number(info.lastInsertRowid);
      await execute(
        "INSERT INTO qr_tokens (item_id, token_hash, token_ref, status) VALUES (?, ?, ?, 'Active')",
        [newId, tokenHash, tokenRef],
        tx
      );

      return newId;
    });

    const created = await queryGet('SELECT * FROM inventory_items WHERE id = ?', [itemId]);
    res.status(201).json({ item: formatItem(created, req) });
  } catch (err) {
    next(err);
  }
});

// ---------- UPDATE ITEM ----------
router.put('/items/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await queryGet(
      'SELECT * FROM inventory_items WHERE id = ? AND is_deleted = 0',
      [id]
    );
    if (!existing) return res.status(404).json({ error: 'Item not found.' });

    const { data, error } = validateItemPayload({ ...existing, ...req.body });
    if (error) return res.status(400).json({ error });

    await execute(
      `UPDATE inventory_items SET
        brand_name = ?, model_name = ?, category = ?, model_number = ?, serial_number = ?,
        condition = ?, warranty_period = ?, warranty_status = ?, purchase_price = ?,
        purchase_date = ?, delivery_date = ?, warranty_start_date = ?, warranty_end_date = ?,
        delivery_address = ?, updated_at = datetime('now')
      WHERE id = ?`,
      [
        data.brand_name,
        data.model_name,
        data.category,
        data.model_number,
        data.serial_number,
        data.condition,
        data.warranty_period,
        data.warranty_status,
        data.purchase_price,
        data.purchase_date,
        data.delivery_date,
        data.warranty_start_date,
        data.warranty_end_date,
        data.delivery_address,
        id,
      ]
    );

    const updated = await queryGet('SELECT * FROM inventory_items WHERE id = ?', [id]);
    res.json({ item: formatItem(updated, req) });
  } catch (err) {
    next(err);
  }
});

// ---------- DELETE / ARCHIVE ITEM ----------
router.delete('/items/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await queryGet(
      'SELECT id FROM inventory_items WHERE id = ? AND is_deleted = 0',
      [id]
    );
    if (!existing) return res.status(404).json({ error: 'Item not found.' });

    await runTransaction(async (tx) => {
      await execute(
        "UPDATE inventory_items SET is_deleted = 1, deleted_at = datetime('now'), qr_status = 'Revoked', updated_at = datetime('now') WHERE id = ?",
        [id],
        tx
      );
      await execute(
        "UPDATE qr_tokens SET status = 'Revoked', revoked_at = datetime('now') WHERE item_id = ? AND status = 'Active'",
        [id],
        tx
      );
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ---------- REGENERATE QR CODE ----------
router.post('/items/:id/regenerate-qr', requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await queryGet(
      'SELECT * FROM inventory_items WHERE id = ? AND is_deleted = 0',
      [id]
    );
    if (!existing) return res.status(404).json({ error: 'Item not found.' });

    await runTransaction(async (tx) => {
      await execute(
        "UPDATE qr_tokens SET status = 'Revoked', revoked_at = datetime('now') WHERE item_id = ? AND status = 'Active'",
        [id],
        tx
      );

      const rawToken = generateQrToken();
      const tokenHash = hashQrToken(rawToken);
      const tokenRef = qrFingerprint(tokenHash);
      const encrypted = encryptQrToken(rawToken);

      await execute(
        "INSERT INTO qr_tokens (item_id, token_hash, token_ref, status) VALUES (?, ?, ?, 'Active')",
        [id, tokenHash, tokenRef],
        tx
      );

      await execute(
        "UPDATE inventory_items SET qr_token_hash = ?, qr_token_ref = ?, qr_encrypted_token = ?, qr_status = 'Active', updated_at = datetime('now') WHERE id = ?",
        [tokenHash, tokenRef, encrypted, id],
        tx
      );
    });

    const updated = await queryGet('SELECT * FROM inventory_items WHERE id = ?', [id]);
    res.json({
      message: 'QR code regenerated. Previous QR token has been permanently revoked.',
      item: formatItem(updated, req),
    });
  } catch (err) {
    next(err);
  }
});

// ---------- PUBLIC QR RESOLVE (supports URL, token, OR Asset ID) ----------
router.post('/scan/resolve', scanLimiter, async (req, res, next) => {
  try {
    const raw = String(req.body?.value || '').trim();
    if (!raw) return res.status(400).json({ error: 'Please enter or scan a valid code.' });

    let token = raw;
    const m = raw.match(/\/scan\/([A-Za-z0-9_-]+)/);
    if (m) token = m[1];

    const tokenHash = hashQrToken(token);
    const tokenRow = await queryGet('SELECT item_id, status FROM qr_tokens WHERE token_hash = ?', [
      tokenHash,
    ]);

    if (tokenRow) {
      const item = await queryGet('SELECT is_deleted FROM inventory_items WHERE id = ?', [
        tokenRow.item_id,
      ]);
      if (!item) return res.status(404).json({ error: 'Product Not Found.' });
      if (item.is_deleted) return res.status(410).json({ error: 'This item has been deleted or archived.' });
      if (tokenRow.status !== 'Active') return res.status(410).json({ error: 'This QR code has been revoked and replaced.' });
      return res.json({ valid: true, token });
    }

    const byAssetId = await queryGet(
      'SELECT qr_encrypted_token, qr_status, is_deleted FROM inventory_items WHERE UPPER(asset_id) = UPPER(?)',
      [raw]
    );

    if (byAssetId) {
      if (byAssetId.is_deleted) return res.status(410).json({ error: 'This item has been deleted or archived.' });
      if (byAssetId.qr_status !== 'Active' || !byAssetId.qr_encrypted_token) {
        return res.status(410).json({ error: 'No active QR code found for this product.' });
      }
      try {
        const decrypted = decryptQrToken(byAssetId.qr_encrypted_token);
        return res.json({ valid: true, token: decrypted });
      } catch {
        return res.status(404).json({ error: 'Product Not Found.' });
      }
    }

    return res.status(404).json({ error: 'Product Not Found. No matching inventory record.' });
  } catch (err) {
    next(err);
  }
});

// ---------- PUBLIC QR LOOKUP ----------
router.get('/scan/:token/public', scanLimiter, async (req, res, next) => {
  try {
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken || rawToken.length < 16) {
      return res.status(400).json({ error: 'Product Not Found. Invalid code.' });
    }

    const tokenHash = hashQrToken(rawToken);
    const tokenRow = await queryGet('SELECT item_id, status FROM qr_tokens WHERE token_hash = ?', [
      tokenHash,
    ]);

    if (!tokenRow) {
      return res.status(404).json({ error: 'Product Not Found.' });
    }

    const item = await queryGet('SELECT * FROM inventory_items WHERE id = ?', [tokenRow.item_id]);

    if (!item) return res.status(404).json({ error: 'Product Not Found.' });
    if (item.is_deleted) return res.status(410).json({ error: 'This item has been deleted or archived.' });
    if (tokenRow.status !== 'Active') {
      return res.status(410).json({
        error: 'This QR code has been revoked and replaced. Please scan the latest sticker.',
      });
    }

    res.json({ item: formatItem(item, req, { includePrivate: false }) });
  } catch (err) {
    next(err);
  }
});

// ---------- ADMIN QR LOOKUP ----------
router.get('/scan/:token/details', requireAdmin, async (req, res, next) => {
  try {
    const rawToken = String(req.params.token || '').trim();
    const tokenHash = hashQrToken(rawToken);
    const tokenRow = await queryGet('SELECT item_id, status FROM qr_tokens WHERE token_hash = ?', [
      tokenHash,
    ]);

    if (!tokenRow) {
      return res.status(404).json({ error: 'Product Not Found.' });
    }

    const item = await queryGet('SELECT * FROM inventory_items WHERE id = ?', [tokenRow.item_id]);

    if (!item) return res.status(404).json({ error: 'Product Not Found.' });
    if (item.is_deleted) return res.status(410).json({ error: 'This item has been deleted or archived.' });
    if (tokenRow.status !== 'Active') {
      return res.status(410).json({ error: 'This QR code has been revoked and replaced.' });
    }

    res.json({ item: formatItem(item, req, { includePrivate: true, includeToken: true }) });
  } catch (err) {
    next(err);
  }
});

export default router;
