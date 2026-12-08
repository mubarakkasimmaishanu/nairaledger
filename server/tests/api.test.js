const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const app = require('../app');
const { pool } = require('../config/db');
const { signToken } = require('../middleware/auth');

let server;
let baseUrl;

async function request(path, { method = 'GET', token, idempotencyKey, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['X-Idempotency-Key'] = idempotencyKey;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json();
  return { status: res.status, json };
}

test.before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}/api`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('auth, wallet deposits, transfers, and admin user controls', async () => {
  const runId = Date.now();
  const aliceEmail = `alice.${runId}@test.local`;
  const bobEmail = `bob.${runId}@test.local`;
  const adminEmail = `admin.${runId}@test.local`;

  const adminHash = await bcrypt.hash('AdminPass123', 10);
  const [adminIns] = await pool.execute(
    `INSERT INTO users (full_name, email, password_hash, role, status) VALUES ('Test Admin', ?, ?, 'admin', 'active')`,
    [adminEmail, adminHash]
  );
  const tempAdminId = adminIns.insertId;
  const adminToken = signToken({ id: tempAdminId, email: adminEmail, role: 'admin' });

  let aliceId;
  let bobId;

  try {
    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.database, 'connected');

    const overviewBefore = await request('/admin/overview', { token: adminToken });
    assert.equal(overviewBefore.status, 200);
    const liquidityBefore = overviewBefore.json.data.metrics.totalLiquidity;
    const txCountBefore = overviewBefore.json.data.metrics.totalTransactions;

    const aliceReg = await request('/auth/register', {
      method: 'POST',
      body: { fullName: 'Alice Test', email: aliceEmail, password: 'Password123' },
    });
    assert.equal(aliceReg.status, 201);
    aliceId = aliceReg.json.data.user.id;

    const bobReg = await request('/auth/register', {
      method: 'POST',
      body: { fullName: 'Bob Test', email: bobEmail, password: 'Password123' },
    });
    assert.equal(bobReg.status, 201);
    bobId = bobReg.json.data.user.id;

    const aliceToken = aliceReg.json.data.token;
    const bobToken = bobReg.json.data.token;
    const bobAccount = bobReg.json.data.wallet.accountNumber;

    const adminUserSearch = await request(`/admin/users?search=${encodeURIComponent(aliceEmail)}`, {
      token: adminToken,
    });
    assert.equal(adminUserSearch.status, 200);
    assert.equal(adminUserSearch.json.data.users.length, 1);

    const depKey = `dep-${runId}`;
    const dep1 = await request('/wallet/deposit', {
      method: 'POST',
      token: aliceToken,
      idempotencyKey: depKey,
      body: { amount: 50000, channel: 'bank_transfer', narration: 'Wallet funding' },
    });
    assert.equal(dep1.status, 201);
    assert.equal(dep1.json.data.balanceAfter, 50000);

    const depReplay = await request('/wallet/deposit', {
      method: 'POST',
      token: aliceToken,
      idempotencyKey: depKey,
      body: { amount: 50000, channel: 'bank_transfer' },
    });
    assert.equal(depReplay.status, 200);
    assert.equal(depReplay.json.idempotentReplay, true);
    assert.equal(depReplay.json.data.balanceAfter, 50000);

    const selfTx = await request('/wallet/transfer', {
      method: 'POST',
      token: aliceToken,
      body: { recipientIdentifier: aliceEmail, amount: 1000 },
    });
    assert.equal(selfTx.status, 400);

    const overTx = await request('/wallet/transfer', {
      method: 'POST',
      token: aliceToken,
      body: { recipientIdentifier: bobAccount, amount: 95000 },
    });
    assert.equal(overTx.status, 400);

    const trf = await request('/wallet/transfer', {
      method: 'POST',
      token: aliceToken,
      idempotencyKey: `trf-${runId}`,
      body: {
        recipientIdentifier: bobAccount,
        amount: 18250.5,
        narration: 'Transfer test',
      },
    });
    assert.equal(trf.status, 201);
    assert.equal(trf.json.data.balanceAfter, 31749.5);

    const bobSummary = await request('/wallet/summary', { token: bobToken });
    assert.equal(bobSummary.json.data.wallet.balance, 18250.5);

    const overviewAfter = await request('/admin/overview', { token: adminToken });
    assert.equal(overviewAfter.json.data.metrics.totalLiquidity, liquidityBefore + 50000);
    assert.equal(overviewAfter.json.data.metrics.totalTransactions, txCountBefore + 2);

    const freezeRes = await request(`/admin/users/${bobId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'frozen' },
    });
    assert.equal(freezeRes.status, 200);

    const bobBlocked = await request('/wallet/summary', { token: bobToken });
    assert.equal(bobBlocked.status, 403);

    const unfreezeRes = await request(`/admin/users/${bobId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'active' },
    });
    assert.equal(unfreezeRes.status, 200);
  } finally {
    const ids = [aliceId, bobId, tempAdminId].filter(Boolean);
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      await pool.execute(
        `DELETE FROM transactions WHERE sender_user_id IN (${placeholders}) OR recipient_user_id IN (${placeholders})`,
        [...ids, ...ids]
      );
      await pool.execute(
        `DELETE FROM admin_audit_logs WHERE admin_user_id IN (${placeholders}) OR target_user_id IN (${placeholders})`,
        [...ids, ...ids]
      );
      await pool.execute(`DELETE FROM users WHERE id IN (${placeholders})`, ids);
    }
  }
});
