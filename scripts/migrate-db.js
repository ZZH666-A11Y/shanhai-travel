'use strict';
const { pool } = require('../backend/src/db');

async function migrate() {
  const conn = await pool.getConnection();
  try {
    const [[lock]] = await conn.execute("SELECT GET_LOCK(CONCAT('shanhai-', LEFT(SHA2(DATABASE(), 256), 48)), 10) AS acquired");
    if (!lock.acquired) throw new Error('已有数据库迁移正在运行');
    const [columns] = await conn.query("SHOW COLUMNS FROM page_views LIKE 'source'");
    if (!columns.length) {
      await conn.query("ALTER TABLE page_views ADD COLUMN source ENUM('legacy','demo','request') NOT NULL DEFAULT 'legacy'");
    }
    const [refund] = await conn.query("SHOW COLUMNS FROM orders LIKE 'refund_amount'");
    if (!refund.length) await conn.query("ALTER TABLE orders ADD COLUMN refund_amount DECIMAL(10,2) DEFAULT NULL");
    console.log('[migrate] page_views.source and orders.refund_amount ready');
  } finally {
    conn.destroy(); // Closing this session also releases its advisory lock.
  }
}

migrate().catch(err => {
  console.error('[migrate]', err.code || err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
