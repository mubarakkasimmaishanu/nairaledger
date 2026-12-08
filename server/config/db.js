const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

function buildPoolConfig(includeDatabase = true) {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    const useSsl =
      process.env.DB_SSL === 'true' ||
      url.searchParams.has('ssl') ||
      url.hostname.includes('tidbcloud.com') ||
      url.hostname.includes('aivencloud.com');

    return {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      ...(includeDatabase ? { database: url.pathname.replace(/^\//, '') } : {}),
      waitForConnections: true,
      connectionLimit: 5,
      connectTimeout: 20000,
      queueLimit: 0,
      decimalNumbers: true,
      ...(useSsl
        ? {
            ssl: {
              minVersion: 'TLSv1.2',
              rejectUnauthorized: process.env.DB_SSL_STRICT === 'true',
            },
          }
        : {}),
    };
  }

  const useSsl = process.env.DB_SSL === 'true';

  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    ...(includeDatabase ? { database: process.env.DB_NAME || 'pantera_transactions' } : {}),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

const pool = mysql.createPool(buildPoolConfig(true));

module.exports = {
  pool,
  buildPoolConfig,
};
