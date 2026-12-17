import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDbPath = path.join(os.tmpdir(), `nearcraft-test-${Date.now()}.db`);
process.env['SQLITE_DB_PATH'] = tempDbPath;
process.env['ADMIN_BOOTSTRAP_PASSCODE'] = 'AdminVerify#2026';

async function runTests() {
  const { createAppServer } = await import('../server.ts');
  const { httpServer } = await createAppServer();

  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const address = httpServer.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function req(urlPath: string, init: RequestInit = {}, token?: string) {
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(`${baseUrl}${urlPath}`, { ...init, headers });
    const data = (await res.json()) as Record<string, any>;
    return { status: res.status, data };
  }

  try {
    // 1. Health Check
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    // 2. Customer Registration & Login
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Test Customer',
        email: 'customer.test@nearcraft.in',
        phone: '+919900112233',
        password: 'Password#123',
        role: 'customer',
        pincode: '560038',
        consentTerms: true,
        consentPrivacy: true,
      }),
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.token);
    const custToken = reg.data.token as string;

    const login = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '+919900112233', password: 'Password#123' }),
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);

    // 3. Location Discovery, Radius, Category & PIN Filter
    const bizRes = await req('/api/businesses?lat=12.9716&lng=77.6412&radiusKm=15');
    assert.equal(bizRes.status, 200);
    assert.ok(bizRes.data.businesses.length >= 4);
    const firstBiz = bizRes.data.businesses[0];
    assert.ok(typeof firstBiz.distanceKm === 'number');

    const detailRes = await req(`/api/businesses/${firstBiz.id}`);
    assert.equal(detailRes.status, 200);
    assert.ok(detailRes.data.items.length >= 1);
    const firstItem = detailRes.data.items[0];

    // 4. Coupon Validation
    const couponRes = await req(
      '/api/coupons/validate',
      {
        method: 'POST',
        body: JSON.stringify({ businessId: firstBiz.id, code: 'LOCAL15', subtotal: 680 }),
      },
      custToken
    );
    assert.equal(couponRes.status, 200);
    assert.equal(couponRes.data.valid, true);

    // 5. Order Creation & Payment Verification
    const orderRes = await req(
      '/api/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          businessId: firstBiz.id,
          items: [{ itemId: firstItem.id, quantity: 2 }],
          fulfillmentMode: 'delivery',
          deliveryAddress: '12th Main, Indiranagar',
          deliveryPincode: '560038',
          couponCode: 'LOCAL15',
        }),
      },
      custToken
    );
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.data.order.id as number;

    const payInit = await req(
      '/api/payments/create-order',
      {
        method: 'POST',
        body: JSON.stringify({ orderId, method: 'upi' }),
      },
      custToken
    );
    assert.equal(payInit.status, 200);
    assert.ok(payInit.data.gatewayOrderId);

    const payVerify = await req(
      '/api/payments/verify',
      {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          gatewayOrderId: payInit.data.gatewayOrderId,
          method: 'upi',
          sandboxAuthorize: true,
        }),
      },
      custToken
    );
    assert.equal(payVerify.status, 200);
    assert.equal(payVerify.data.verified, true);
    assert.equal(payVerify.data.order.status, 'confirmed');
    assert.equal(payVerify.data.order.payment_status, 'paid');

    // 6. Favorites, Review & Direct Chat
    const fav = await req(`/api/favorites/${firstBiz.id}`, { method: 'POST' }, custToken);
    assert.equal(fav.status, 200);
    assert.equal(fav.data.isFavorite, true);

    const rev = await req(
      '/api/reviews',
      {
        method: 'POST',
        body: JSON.stringify({
          businessId: firstBiz.id,
          rating: 5,
          comment: 'Fresh batch and timely hyperlocal delivery.',
        }),
      },
      custToken
    );
    assert.equal(rev.status, 201);

    const chat = await req(
      `/api/conversations/${firstBiz.id}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ body: 'Please include napkins with order.' }),
      },
      custToken
    );
    assert.equal(chat.status, 201);

    // 7. Business Owner Dashboard & Order Progression
    const ownerDemo = await req('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role: 'owner' }),
    });
    assert.equal(ownerDemo.status, 200);
    const ownerToken = ownerDemo.data.token as string;

    const ownerDash = await req('/api/owner/dashboard', {}, ownerToken);
    assert.equal(ownerDash.status, 200);
    assert.ok(ownerDash.data.businesses.length >= 1);

    const statusUpd = await req(
      `/api/owner/orders/${orderId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'preparing' }),
      },
      ownerToken
    );
    assert.equal(statusUpd.status, 200);
    assert.equal(statusUpd.data.order.status, 'preparing');

    // 8. Admin Login, Monetization Control & SQLite Backup
    const adminLogin = await req('/api/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify({ passcode: 'AdminVerify#2026' }),
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token as string;

    const adminOverview = await req('/api/admin/overview', {}, adminToken);
    assert.equal(adminOverview.status, 200);
    assert.ok(adminOverview.data.kpis.gmv > 0);

    const monetizationUpd = await req(
      '/api/admin/monetization',
      {
        method: 'PATCH',
        body: JSON.stringify({ default_commission_rate: 9.0 }),
      },
      adminToken
    );
    assert.equal(monetizationUpd.status, 200);

    const backupRes = await req('/api/admin/backup', { method: 'POST' }, adminToken);
    assert.equal(backupRes.status, 201);
    assert.ok(backupRes.data.backup.filename.endsWith('.db'));
    if (backupRes.data.backup.path && fs.existsSync(backupRes.data.backup.path)) {
      fs.unlinkSync(backupRes.data.backup.path);
    }

    // 9. Platform Config Sync, Owner Profile/Item/Coupon Edits, Admin Category Override & Order Cancel Stock Restoration
    const platCfg = await req('/api/platform-config');
    assert.equal(platCfg.status, 200);
    assert.equal(platCfg.data.platformName, 'NearCraft');

    const bizUpd = await req(
      `/api/owner/businesses/${firstBiz.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ openingHours: '07:00 AM - 09:00 PM' }),
      },
      ownerToken
    );
    assert.equal(bizUpd.status, 200);
    assert.equal(bizUpd.data.business.opening_hours, '07:00 AM - 09:00 PM');

    const itemUpd = await req(
      `/api/owner/items/${firstItem.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ price: 350, stockQty: 25 }),
      },
      ownerToken
    );
    assert.equal(itemUpd.status, 200);
    assert.equal(itemUpd.data.item.price, 350);

    const catUpd = await req(
      '/api/admin/categories/1',
      {
        method: 'PATCH',
        body: JSON.stringify({ commissionRate: 7.5 }),
      },
      adminToken
    );
    assert.equal(catUpd.status, 200);

    // Order creation + cancellation restores stock
    const order2Res = await req(
      '/api/orders',
      {
        method: 'POST',
        body: JSON.stringify({
          businessId: firstBiz.id,
          items: [{ itemId: firstItem.id, quantity: 2 }],
          fulfillmentMode: 'pickup',
        }),
      },
      custToken
    );
    assert.equal(order2Res.status, 201);
    const cancelRes = await req(
      `/api/orders/${order2Res.data.order.id}/cancel`,
      { method: 'PATCH' },
      custToken
    );
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.order.status, 'cancelled');

    const detailAfterCancel = await req(`/api/businesses/${firstBiz.id}`);
    const restoredItem = detailAfterCancel.data.items.find((i: { id: number }) => i.id === firstItem.id);
    assert.equal(restoredItem.stock_qty, 25);

    console.log('ALL_API_INTEGRATION_TESTS_PASSED');
  } finally {
    httpServer.close();
    if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
    if (fs.existsSync(`${tempDbPath}-wal`)) fs.unlinkSync(`${tempDbPath}-wal`);
    if (fs.existsSync(`${tempDbPath}-shm`)) fs.unlinkSync(`${tempDbPath}-shm`);
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('TEST_SUITE_FAILED:', err);
    process.exit(1);
  });
