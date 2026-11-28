'use strict';
/**
 * 全局配置：所有可变项都来自环境变量，方便本地 / 云服务器切换。
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const root = path.join(__dirname, '..', '..');

const production = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET || '';
if (Buffer.byteLength(jwtSecret) < 32 || /change[-_ ]?me|^<.*>$/i.test(jwtSecret)) {
  throw new Error('请在 backend/.env 配置至少 32 字节的随机 JWT_SECRET');
}
if (!['true', 'false', undefined].includes(process.env.DB_SSL)) {
  throw new Error('DB_SSL 仅支持 true 或 false');
}
if (production && (!process.env.DB_USER || !process.env.DB_PASSWORD)) {
  throw new Error('生产环境需要显式配置 DB_USER 与 DB_PASSWORD');
}
const ssl = process.env.DB_SSL === 'true' ? {
  rejectUnauthorized: true,
  verifyIdentity: true,
  ...(process.env.DB_SSL_CA ? { ca: require('fs').readFileSync(process.env.DB_SSL_CA) } : {})
} : undefined;

module.exports = {
  root,
  frontendDir: path.join(root, 'frontend'),
  uploadDir: process.env.UPLOAD_DIR || path.join(root, 'frontend', 'uploads'),
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || (production ? '127.0.0.1' : '0.0.0.0'),
  jwtSecret,
  jwtExpires: process.env.JWT_EXPIRES || '7d',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'shanhai',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'shanhai_travel',
    charset: 'utf8mb4',
    ssl,
    connectTimeout: 10000,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true,
    timezone: '+08:00'
  }
};
