'use strict';
/**
 * 数据库结构校准（幂等）—— Ver5.1 起同时负责老库升级
 *
 *   node scripts/migrate-db.js
 *
 * 作用：把「Ver4.0 时代建的库」补齐到 Ver5.1 需要的结构，可重复执行。
 * 只做加法，不删表、不清数据；新库用 scripts/init-db.js 直接建最新的表即可。
 * 逻辑在 backend/src/db/schema-sync.js，应用启动时也会自动跑一遍（AUTO_SCHEMA=0 可关闭）。
 */
const { pool } = require('../backend/src/db');
const { syncSchema } = require('../backend/src/db/schema-sync');

const log = (msg) => console.log(`[migrate] ${msg}`);

async function migrate() {
  const conn = await pool.getConnection();
  try {
    const done = await syncSchema(conn, log);
    if (!done.length) log('无需变更');
    log('结构已是最新（Ver5.1）');
  } finally {
    conn.destroy(); // 关闭会话同时释放 advisory lock
  }
}

migrate().catch((err) => {
  console.error('[migrate]', err.code || err.message);
  process.exitCode = 1;
}).finally(() => pool.end());
