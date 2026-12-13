'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { ApiError } = require('../utils/http');

function credentialVersion(hash) {
  return require('crypto').createHmac('sha256', config.jwtSecret).update(hash).digest('hex');
}

function sign(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, version: credentialVersion(user.password_hash) },
    config.jwtSecret,
    { expiresIn: config.jwtExpires }
  );
}

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.headers['x-token']) return String(req.headers['x-token']);
  return null;
}

/** 解析 token 但绝不报错；用于“登录可选”的接口 */
async function optionalAuth(req, _res, next) {
  req.user = null;
  const token = readToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const row = await db.queryOne(
        'SELECT id, username, display_name, avatar, role, status, password_hash FROM users WHERE id = ?',
        [payload.id]
      );
      if (row && row.status === 'active' && payload.version === credentialVersion(row.password_hash)) {
        delete row.password_hash;
        req.user = row;
      }
    } catch (_) { /* 过期或伪造的 token 按未登录处理 */ }
  }
  next();
}

async function requireAuth(req, _res, next) {
  await optionalAuth(req, _res, () => {});
  if (!req.user) return next(new ApiError(401, '请先登录', 'UNAUTHORIZED'));
  next();
}

async function requireAdmin(req, _res, next) {
  await requireAuth(req, _res, () => {});
  if (!req.user) return next(new ApiError(401, '请先登录', 'UNAUTHORIZED'));
  if (req.user.role !== 'admin') return next(new ApiError(403, '需要管理员权限', 'FORBIDDEN'));
  next();
}

module.exports = { sign, optionalAuth, requireAuth, requireAdmin, readToken };
