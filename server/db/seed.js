const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { buildPoolConfig } = require('../config/db');

async function seed() {
  const dbName = process.env.DATABASE_URL
    ? new URL(process.env.DATABASE_URL).pathname.replace(/^\//, '')
    : process.env.DB_NAME || 'pantera_transactions';

  console.log(`[Seed] Connecting to MySQL server to ensure database "${dbName}" exists...`);
  try {
    const bootstrapConn = await mysql.createConnection(buildPoolConfig(false));
    await bootstrapConn
      .query(
        `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
      )
      .catch(() => {
        console.log(`[Seed] Using pre-provisioned database "${dbName}".`);
      });
    await bootstrapConn.end();
  } catch (err) {
    // Some managed cloud MySQL hosts require connecting directly with the database name
    console.log(`[Seed] Proceeding directly with database "${dbName}" (${err.code || 'info'}).`);
  }

  const conn = await mysql.createConnection(buildPoolConfig(true));
  try {
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    const rawSql = fs.readFileSync(schemaPath, 'utf8');
    const statements = rawSql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      await conn.query(stmt);
    }
    console.log('[Seed] Database schema applied cleanly.');

    const [existing] = await conn.execute('SELECT COUNT(*) AS count FROM users');
    if (existing[0].count > 0) {
      console.log('[Seed] Demo accounts already exist — skipping duplicate seed.');
      return;
    }

    await conn.beginTransaction();

    const adminHash = await bcrypt.hash('Admin@1234', 12);
    const userHash = await bcrypt.hash('User@1234', 12);

    const [adminRes] = await conn.execute(
      `INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')`,
      ['Pantera System Admin', 'admin@pantera.demo', adminHash]
    );
    const [mubarakRes] = await conn.execute(
      `INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'user', 'active')`,
      ['Mubarak Kasim', 'mubarak@pantera.demo', userHash]
    );
    const [aminaRes] = await conn.execute(
      `INSERT INTO users (full_name, email, password_hash, role, status) VALUES (?, ?, ?, 'user', 'active')`,
      ['Amina Yusuf', 'amina@pantera.demo', userHash]
    );

    const adminId = adminRes.insertId;
    const mubarakId = mubarakRes.insertId;
    const aminaId = aminaRes.insertId;

    await conn.execute(
      `INSERT INTO wallets (user_id, account_number, currency, balance) VALUES
        (?, '1000000001', 'NGN', 250000.00),
        (?, '2048591023', 'NGN', 145500.00),
        (?, '2093847561', 'NGN', 82000.00)`,
      [adminId, mubarakId, aminaId]
    );

    // Seed realistic ledger history whose balances reconcile 100% mathematically
    await conn.execute(
      `INSERT INTO transactions
        (reference, idempotency_key, type, status, amount, currency, channel, sender_user_id, recipient_user_id,
         sender_balance_before, sender_balance_after, recipient_balance_before, recipient_balance_after, narration)
       VALUES
        ('PTX-20261207-SEED0001', 'seed-idem-1', 'deposit', 'completed', 250000.00, 'NGN', 'bank_transfer', NULL, ?, NULL, NULL, 0.00, 250000.00, 'Initial treasury funding'),
        ('PTX-20261207-SEED0002', 'seed-idem-2', 'deposit', 'completed', 175000.00, 'NGN', 'bank_transfer', NULL, ?, NULL, NULL, 0.00, 175000.00, 'Wallet deposit via NIP transfer'),
        ('PTX-20261207-SEED0003', 'seed-idem-3', 'deposit', 'completed', 52500.00, 'NGN', 'card', NULL, ?, NULL, NULL, 0.00, 52500.00, 'Card funding simulation'),
        ('PTX-20261208-SEED0004', 'seed-idem-4', 'transfer', 'completed', 42000.00, 'NGN', 'internal', ?, ?, 175000.00, 133000.00, 52500.00, 94500.00, 'UI/UX sprint milestone settlement'),
        ('PTX-20261208-SEED0005', 'seed-idem-5', 'transfer', 'completed', 12500.00, 'NGN', 'internal', ?, ?, 94500.00, 82000.00, 133000.00, 145500.00, 'Shared cloud hosting reimbursement')`,
      [adminId, mubarakId, aminaId, mubarakId, aminaId, aminaId, mubarakId]
    );

    await conn.commit();
    console.log('[Seed] Demo accounts & ledger seeded successfully!');
    console.log('  Admin -> admin@pantera.demo   / Admin@1234 (Acct: 1000000001)');
    console.log('  User1 -> mubarak@pantera.demo / User@1234  (Acct: 2048591023)');
    console.log('  User2 -> amina@pantera.demo   / User@1234  (Acct: 2093847561)');
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('[Seed] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  seed();
}

module.exports = { seed };
