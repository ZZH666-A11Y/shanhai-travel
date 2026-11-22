'use strict';
/**
 * 全局配置：所有可变项都来自环境变量，方便本地 / 云服务器切换。
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const root = path.join(__dirname, '..', '..');

module.exports = {
  root,
  frontendDir: path.join(root, 'frontend'),
  uploadDir: path.join(root, 'frontend', 'uploads'),
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET || 'shanhai-travel-dev-secret-change-me',
  jwtExpires: process.env.JWT_EXPIRES || '7d',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'shanhai',
    password: process.env.DB_PASSWORD || 'Shanhai666',
    database: process.env.DB_NAME || 'shanhai_travel',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true,
    timezone: '+08:00'
  }
};
