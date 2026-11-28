'use strict';
/**
 * 初始化数据库脚本
 *
 *   node scripts/init-db.js            # 建表 + 导入演示数据
 *   node scripts/init-db.js --schema   # 只建表（仅限空库）
 *
 * 连接信息依次取自：进程环境 > backend/.env
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadMysql() {
  try {
    return require('mysql2/promise');
  } catch (_) {
    return require(path.join(ROOT, 'backend', 'node_modules', 'mysql2', 'promise.js'));
  }
}

async function main() {
  const { db } = require('../backend/src/config');
  if (process.env.NODE_ENV === 'production') throw new Error('演示初始化禁止用于生产环境');
  const onlySchema = process.argv.includes('--schema');
  const conn = await loadMysql().createConnection({ ...db, multipleStatements: true });
  try {
    const [tables] = await conn.query('SHOW TABLES');
    if (tables.length) throw new Error('目标库非空，初始化已停止。请选择独立空库');
    const schemaFile = path.join(ROOT, 'database', 'schema.sql');
    const seedFile = path.join(ROOT, 'database', 'seed.sql');

    console.log('[init-db] 执行 schema.sql ...');
    await conn.query(fs.readFileSync(schemaFile, 'utf8'));
    console.log('[init-db] schema 完成');

    if (!onlySchema) {
      console.log('[init-db] 执行 seed.sql ...');
      await conn.query(fs.readFileSync(seedFile, 'utf8'));
      console.log('[init-db] 演示数据导入完成');
      await fillPageViews(conn);
    }

  } finally {
    await conn.end();
  }
  console.log('[init-db] 全部完成 ✅');
}

/** 造 30 天的访问日志，让数据看板一打开就有曲线可看 */
async function fillPageViews(conn) {
  const pages = [
    '/home.html', '/destinations.html', '/destination-detail.html', '/guides.html',
    '/guide-detail.html', '/booking.html', '/favorites.html', '/profile.html', '/publish.html'
  ];
  const rows = [];
  const now = Date.now();
  for (let day = 29; day >= 0; day -= 1) {
    const base = 40 + Math.round(30 * Math.sin((29 - day) / 4.2)) + Math.round(Math.random() * 25);
    const count = Math.max(12, base);
    for (let i = 0; i < count; i += 1) {
      const at = new Date(now - day * 86400000 - Math.round(Math.random() * 86399000));
      const stamp = at.toISOString().slice(0, 19).replace('T', ' ');
      rows.push([pages[Math.floor(Math.random() * pages.length)], stamp]);
    }
  }
  const chunk = 500;
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    await conn.query(
      `INSERT INTO page_views (path, created_at, source) VALUES ${part.map(() => "(?,?,'demo')").join(',')}`,
      part.flat()
    );
  }
  console.log(`[init-db] 已生成 ${rows.length} 条访问日志（近 30 天）`);
}

main().catch((err) => {
  console.error('[init-db] 失败：', err.message);
  if (err.code === 'ER_ACCESS_DENIED_ERROR') {
    console.error('        请检查 database/README 或 backend/.env 中的数据库账号密码。');
  }
  process.exit(1);
});
