import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://127.0.0.1:5000';

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function run() {
  // 1. Health check
  const health = await req('/api/health');
  assert.equal(health.status, 200);

  // 2. Protected route blocks unauthenticated requests
  const unauth = await req('/api/items');
  assert.equal(unauth.status, 401);

  // 3. Invalid login rejected
  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401);

  // 4. Valid admin login
  const login = await req('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD || 'Admin@SST2026' }),
  });
  assert.equal(login.status, 200);
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${login.body.token}`,
  };

  // 5. Create item with independent optional dates
  const created = await req('/api/items', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      brand_name: 'ASUS',
      model_name: 'VivoBook 15',
      category: 'Laptop',
      model_number: 'X1504VA',
      serial_number: `SN-${Date.now()}`,
      warranty_status: 'Active',
      purchase_price: 52000,
      purchase_date: '2026-12-10',
      delivery_date: '2026-12-15',
      warranty_start_date: '2026-12-20',
      warranty_end_date: '2029-12-19',
      delivery_address: 'Mumbai Office',
    }),
  });
  assert.equal(created.status, 201);
  const item = created.body.item;
  assert.match(item.asset_id, /^SST-\d{6}$/);
  assert.equal(item.purchase_date, '2026-12-10');
  assert.equal(item.delivery_date, '2026-12-15');
  assert.equal(item.warranty_start_date, '2026-12-20');
  assert.equal(item.warranty_end_date, '2029-12-19');
  const oldToken = item.qr_token;

  // 6. Search & filter
  const searchRes = await req(`/api/items?search=${encodeURIComponent(item.asset_id)}`, { headers });
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.body.items.length, 1);

  // 7. Public QR scan exposes ONLY Asset ID, Brand, Model, Category
  const pubScan = await req(`/api/scan/${oldToken}/public`);
  assert.equal(pubScan.status, 200);
  assert.equal(pubScan.body.item.asset_id, item.asset_id);
  assert.equal(pubScan.body.item.brand_name, 'ASUS');
  assert.equal(pubScan.body.item.purchase_price, undefined);
  assert.equal(pubScan.body.item.serial_number, undefined);
  assert.equal(pubScan.body.item.delivery_address, undefined);

  // 8. Admin QR scan exposes full private details
  const adminScan = await req(`/api/scan/${oldToken}/details`, { headers });
  assert.equal(adminScan.status, 200);
  assert.equal(adminScan.body.item.purchase_price, 52000);
  assert.equal(adminScan.body.item.delivery_address, 'Mumbai Office');

  // 9. Update item preserves Asset ID & QR
  const updated = await req(`/api/items/${item.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ model_name: 'VivoBook 15 OLED' }),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.item.asset_id, item.asset_id);
  assert.equal(updated.body.item.qr_token, oldToken);

  // 10. Regenerate QR revokes old token immediately & keeps Asset ID
  const regen = await req(`/api/items/${item.id}/regenerate-qr`, { method: 'POST', headers });
  assert.equal(regen.status, 200);
  const newToken = regen.body.item.qr_token;
  assert.notEqual(newToken, oldToken);
  assert.equal(regen.body.item.asset_id, item.asset_id);

  const oldCheck = await req(`/api/scan/${oldToken}/public`);
  assert.equal(oldCheck.status, 410);

  const newCheck = await req(`/api/scan/${newToken}/public`);
  assert.equal(newCheck.status, 200);

  // 11. Delete item revokes its active QR immediately
  const del = await req(`/api/items/${item.id}`, { method: 'DELETE', headers });
  assert.equal(del.status, 200);

  const deletedCheck = await req(`/api/scan/${newToken}/public`);
  assert.equal(deletedCheck.status, 410);

  console.log('ALL 4-PAGE SIMPLE INVENTORY & QR CHECKS PASSED!');
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});

