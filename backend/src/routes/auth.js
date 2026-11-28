'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { sign, requireAuth } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const router = express.Router();

const publicUser = (u) => ({
  id: u.id, username: u.username, displayName: u.display_name, avatar: u.avatar,
  bio: u.bio, city: u.city, email: u.email, phone: u.phone, role: u.role,
  createdAt: u.created_at
});

/** 注册 */
router.post('/register', wrap(async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const displayName = String(req.body.displayName || '').trim() || username;
  const email = String(req.body.email || '').trim() || null;

  assert(/^[A-Za-z0-9_]{3,20}$/.test(username), 400, '用户名需为 3-20 位字母、数字或下划线', 'BAD_USERNAME');
  assert(password.length >= 6, 400, '密码至少 6 位', 'BAD_PASSWORD');
  assert(password.length <= 40, 400, '密码过长', 'BAD_PASSWORD');

  assert(!email || (email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)), 400, '邮箱格式不正确', 'BAD_EMAIL');
  assert(displayName.length <= 60, 400, '昵称过长', 'BAD_NAME');
  const exists = await db.queryOne('SELECT id FROM users WHERE username = ?', [username]);
  assert(!exists, 409, '该用户名已被注册', 'USERNAME_TAKEN');
  if (email) {
    const mail = await db.queryOne('SELECT id FROM users WHERE email = ?', [email]);
    assert(!mail, 409, '该邮箱已被注册', 'EMAIL_TAKEN');
  }

  const hash = await bcrypt.hash(password, 10);
  const result = await db.query(
    'INSERT INTO users (username, email, password_hash, display_name, avatar, role) VALUES (?,?,?,?,?,"user")',
    [username, email, hash, displayName, '🌿']
  );
  const user = await db.queryOne('SELECT * FROM users WHERE id = ?', [result.insertId]);
  ok(res, { token: sign(user), user: publicUser(user) }, '注册成功');
}));

/** 登录 */
router.post('/login', wrap(async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  assert(username && password, 400, '请输入用户名和密码', 'EMPTY');

  const user = await db.queryOne('SELECT * FROM users WHERE username = ? OR email = ?', [username, username]);
  assert(user, 401, '用户名或密码不正确', 'BAD_CREDENTIALS');
  assert(user.status === 'active', 403, '该账号已被停用，请联系管理员', 'BANNED');

  const match = await bcrypt.compare(password, user.password_hash);
  assert(match, 401, '用户名或密码不正确', 'BAD_CREDENTIALS');

  await db.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  ok(res, { token: sign(user), user: publicUser(user) }, '登录成功');
}));

/** 当前登录用户 */
router.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await db.queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
  ok(res, publicUser(user));
}));

/** 修改昵称 / 头像 / 简介 / 城市 / 邮箱 */
router.put('/me', requireAuth, wrap(async (req, res) => {
  const fields = [];
  const params = [];
  const map = { displayName: 'display_name', avatar: 'avatar', bio: 'bio', city: 'city', email: 'email', phone: 'phone' };
  for (const [key, col] of Object.entries(map)) {
    if (req.body[key] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(String(req.body[key]).slice(0, 200));
    }
  }
  assert(fields.length, 400, '没有需要更新的内容', 'EMPTY');
  params.push(req.user.id);
  await db.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
  const user = await db.queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
  ok(res, publicUser(user), '资料已保存');
}));

/** 修改密码 */
router.put('/password', requireAuth, wrap(async (req, res) => {
  const oldPassword = String(req.body.oldPassword || '');
  const newPassword = String(req.body.newPassword || '');
  assert(newPassword.length >= 6 && newPassword.length <= 40, 400, '新密码至少 6 位', 'BAD_PASSWORD');
  const user = await db.queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const match = await bcrypt.compare(oldPassword, user.password_hash);
  assert(match, 400, '当前密码不正确', 'BAD_OLD_PASSWORD');
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), user.id]);
  ok(res, null, '密码已更新');
}));

/** 退出登录（JWT 无状态，前端清 token 即可；保留接口便于以后加黑名单） */
router.post('/logout', (req, res) => ok(res, null, '已退出登录'));

module.exports = router;
