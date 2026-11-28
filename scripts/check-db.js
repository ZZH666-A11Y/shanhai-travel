'use strict';
/**
 * check-db.js —— 快速检查数据库是否存在、表是否齐全（供 start-local.bat 调用）
 * 退出码 0 = 可以用，1 = 需要 init-db.js
 */
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

function loadMysql() {
  try { return require('mysql2/promise'); }
  catch (e) {
    return require(path.join(ROOT, 'backend', 'node_modules', 'mysql2', 'promise.js'));
  }
}

const mysql = loadMysql();
const { db: cfg } = require('../backend/src/config');

const REQUIRED = ['users', 'destinations', 'destination_images', 'tickets', 'experiences', 'packages', 'hotels',
  'hotel_rooms', 'addons', 'guides', 'posts', 'comments', 'favorites', 'orders', 'order_items',
  'page_views', 'notices'];

(async () => {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
  } catch (err) {
    console.log('[check-db] cannot connect: ' + err.code);
    console.log('[check-db] check MySQL80 service and the shanhai account first.');
    process.exit(1);
  }
  try {
    const [rows] = await conn.query('SHOW TABLES');
    const have = rows.map((r) => Object.values(r)[0]);
    const missing = REQUIRED.filter((t) => have.indexOf(t) < 0);
    if (missing.length) {
      console.log('[check-db] missing tables: ' + missing.join(', '));
      process.exit(1);
    }
    const [[cnt]] = await conn.query('SELECT COUNT(*) AS n FROM destinations');
    await conn.query('SELECT refund_amount, request_key, request_hash FROM orders LIMIT 0');
    await conn.query('SELECT source FROM page_views LIMIT 0');
    console.log('[check-db] database ok: ' + have.length + ' tables, ' + cnt.n + ' destinations.');

  } finally {
    await conn.end();
  }
})().catch((e) => {
  console.error('[check-db] verify schema and migrations: ' + (e.code || e.name));
  process.exit(1);
});
