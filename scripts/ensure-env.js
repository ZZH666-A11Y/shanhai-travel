'use strict';
/**
 * 本地环境文件准备（幂等）
 *
 *   node scripts/ensure-env.js
 *
 * 1. backend/.env 不存在时，从 backend/.env.example 复制一份；
 * 2. JWT_SECRET 为空、太短或还是示例值，就生成一个 64 位随机串；
 * 3. DB_PASSWORD 为空时填本地默认值 Shanhai666（与 bootstrap-db.js 一致）。
 *
 * 只改本地开发用的 .env，不会覆盖你已经手填的其它项。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT, 'backend', '.env');
const EXAMPLE_PATH = path.join(ROOT, 'backend', '.env.example');

function parse(text) {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (m) map.set(m[1], m[2].trim());
  }
  return map;
}

function setKey(text, key, value) {
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  if (re.test(text)) return text.replace(re, `${key}=${value}`);
  return `${text.replace(/\s*$/, '')}\n${key}=${value}\n`;
}

function main() {
  let text;
  if (fs.existsSync(ENV_PATH)) {
    text = fs.readFileSync(ENV_PATH, 'utf8');
  } else {
    text = fs.readFileSync(EXAMPLE_PATH, 'utf8');
    console.log('[env] backend/.env 不存在，已从 .env.example 复制');
  }

  const env = parse(text);
  const secret = env.get('JWT_SECRET') || '';
  const weak = !secret || secret.length < 32 || /change-me|changeme|secret/i.test(secret);
  if (weak) {
    text = setKey(text, 'JWT_SECRET', crypto.randomBytes(32).toString('hex'));
    console.log('[env] 已生成新的 JWT_SECRET（64 位随机串）');
  }
  if (!env.get('DB_PASSWORD')) {
    text = setKey(text, 'DB_PASSWORD', 'Shanhai666');
    console.log('[env] DB_PASSWORD 为空，已填入本地默认值');
  }

  fs.writeFileSync(ENV_PATH, text);
  console.log(`[env] 就绪：${ENV_PATH}`);
}

try {
  main();
} catch (err) {
  console.error('[env] 失败：', err.message);
  process.exitCode = 1;
}
