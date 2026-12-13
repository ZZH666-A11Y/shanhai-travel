'use strict';
/**
 * 本地数据库引导脚本
 *
 * 目标：让没有手动建过库的同学也能一键跑起来。
 * 1. 优先用 backend/.env 里的 shanhai 账号连接，成功则直接退出；
 * 2. 失败时尝试用 MySQL root 账号登录（会提示输入 root 密码，空密码直接回车）；
 * 3. 自动创建 shanhai_travel 库、shanhai 用户并授权。
 *
 * 只创建库和账号，不建表；建表仍由 scripts/init-db.js 完成。
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ROOT = path.resolve(__dirname, '..');

function loadMysql() {
  try {
    return require('mysql2/promise');
  } catch (_) {
    return require(path.join(ROOT, 'backend', 'node_modules', 'mysql2', 'promise.js'));
  }
}

function loadEnv() {
  const envPath = path.join(ROOT, 'backend', '.env');
  const env = {};
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

async function canConnect(mysql, conf) {
  try {
    const conn = await mysql.createConnection({ ...conf, connectTimeout: 4000 });
    await conn.end();
    return true;
  } catch (_) {
    return false;
  }
}

async function main() {
  const mysql = loadMysql();
  const env = loadEnv();
  const dbName = env.DB_NAME || 'shanhai_travel';
  const dbUser = env.DB_USER || 'shanhai';
  const dbPassword = env.DB_PASSWORD || 'Shanhai666';
  const host = env.DB_HOST || '127.0.0.1';
  const port = Number(env.DB_PORT || 3306);

  const appConf = { host, port, user: dbUser, password: dbPassword, database: dbName };
  if (await canConnect(mysql, appConf)) {
    console.log(`[bootstrap-db] 已能使用 ${dbUser}@${host}:${port}/${dbName}，无需初始化账号。`);
    return;
  }

  console.log('[bootstrap-db] 应用账号还连不上，尝试用 MySQL root 创建库和账号。');
  console.log('              如果本机 root 没有密码，直接回车即可；输入内容会显示在屏幕上。');
  const rootPassword = await ask('MySQL root 密码（可留空）: ');

  let root;
  try {
    root = await mysql.createConnection({
      host, port, user: 'root', password: rootPassword,
      multipleStatements: true, connectTimeout: 5000
    });
  } catch (err) {
    console.error('\n[bootstrap-db] root 登录失败：' + err.message);
    console.error('请确认：');
    console.error('  1) MySQL 服务已启动（Windows 服务名通常是 MySQL80）；');
    console.error('  2) root 密码正确；');
    console.error('  3) 端口是 3306（可在 backend/.env 的 DB_PORT 修改）。');
    console.error('也可以手动执行 database/schema.sql 和 database/seed.sql，再运行 npm start。');
    process.exitCode = 1;
    return;
  }

  await root.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  for (const h of ['localhost', '127.0.0.1']) {
    await root.query(`CREATE USER IF NOT EXISTS '${dbUser}'@'${h}' IDENTIFIED BY ${root.escape(dbPassword)}`);
    await root.query(`ALTER USER '${dbUser}'@'${h}' IDENTIFIED BY ${root.escape(dbPassword)}`);
    await root.query(`GRANT ALL PRIVILEGES ON \`${dbName}\`.* TO '${dbUser}'@'${h}'`);
  }
  await root.query('FLUSH PRIVILEGES');
  await root.end();
  console.log(`[bootstrap-db] 已创建数据库 ${dbName} 和账号 ${dbUser}。`);
}

main().catch((err) => {
  console.error('[bootstrap-db] 失败：', err.message);
  process.exitCode = 1;
});