'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const router = express.Router();
router.use(requireAuth);

/** GET /api/me/stats  我的行程概览（个人中心顶部卡片） */
router.get('/stats', wrap(async (req, res) => {
  const rows = await db.query(
    'SELECT status, COUNT(*) AS c, COALESCE(SUM(amount),0) AS amount FROM orders WHERE user_id = ? GROUP BY status',
    [req.user.id]
  );
  const byStatus = { pending: 0, paid: 0, cancelled: 0, refunded: 0 };
  let totalSpent = 0;
  let totalOrders = 0;
  for (const r of rows) {
    byStatus[r.status] = Number(r.c);
    totalOrders += Number(r.c);
    if (r.status === 'paid') totalSpent += Number(r.amount);
  }

  const [fav, posts, comments, upcoming, likes, cities] = await Promise.all([
    db.queryOne('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?', [req.user.id]),
    db.queryOne('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?', [req.user.id]),
    db.queryOne('SELECT COUNT(*) AS c FROM comments WHERE user_id = ?', [req.user.id]),
    db.queryOne(
      `SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND status = 'paid' AND (check_in IS NULL OR check_in >= CURDATE())`,
      [req.user.id]
    ),
    db.queryOne(
      `SELECT
        (SELECT COALESCE(SUM(likes),0) FROM posts WHERE user_id = ?) +
        (SELECT COALESCE(SUM(like_count),0) FROM guides WHERE author_id = ?) AS c`,
      [req.user.id, req.user.id]
    ),
    db.queryOne(
      `SELECT COUNT(DISTINCT destination_id) AS c FROM (
         SELECT destination_id FROM orders WHERE user_id = ? AND destination_id IS NOT NULL
         UNION
         SELECT target_id AS destination_id FROM favorites WHERE user_id = ? AND target_type = 'destination'
       ) t`,
      [req.user.id, req.user.id]
    )
  ]);

  ok(res, {
    totalOrders,
    byStatus,
    upcoming: Number(upcoming.c),
    favorites: Number(fav.c),
    posts: Number(posts.c),
    comments: Number(comments.c),
    likes: Number(likes.c || 0),
    cities: Number(cities.c || 0),
    totalSpent: Number(totalSpent.toFixed(2)),
    note: '累计花费为模拟支付金额，不涉及真实资金'
  });
}));

/** GET /api/me/comments  我发表过的评论 */
router.get('/comments', wrap(async (req, res) => {
  const rows = await db.query(
    `SELECT c.*,
            CASE c.target_type
              WHEN 'destination' THEN (SELECT name FROM destinations WHERE id = c.target_id)
              WHEN 'guide' THEN (SELECT title FROM guides WHERE id = c.target_id)
              WHEN 'post' THEN (SELECT title FROM posts WHERE id = c.target_id)
            END AS target_title
     FROM comments c WHERE c.user_id = ? ORDER BY c.created_at DESC LIMIT 100`,
    [req.user.id]
  );
  ok(res, { total: rows.length, items: rows });
}));

/** 通知偏好：真实存库，刷新/换设备都能恢复（缺陷 U48） */
const DEFAULT_SETTINGS = {
  notifyOrder: true,
  notifyComment: true,
  notifyFollow: true,
  notifyPromo: false,
  emailDigest: false,
  coverImage: ''
};

router.get('/settings', wrap(async (req, res) => {
  const row = await db.queryOne('SELECT settings FROM users WHERE id = ?', [req.user.id]);
  let saved = {};
  try { saved = typeof row.settings === 'string' ? JSON.parse(row.settings) : (row.settings || {}); } catch (e) { saved = {}; }
  ok(res, { ...DEFAULT_SETTINGS, ...saved });
}));

router.put('/settings', wrap(async (req, res) => {
  const row = await db.queryOne('SELECT settings FROM users WHERE id = ?', [req.user.id]);
  let saved = {};
  try { saved = typeof row.settings === 'string' ? JSON.parse(row.settings) : (row.settings || {}); } catch (e) { saved = {}; }
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (key === 'coverImage') continue;
    if (req.body[key] !== undefined) saved[key] = Boolean(req.body[key]);
  }
  if (req.body.coverImage !== undefined) {
    const cover = String(req.body.coverImage || '').trim();
    // 只接受本站上传目录或 http(s) 地址，避免把 javascript: 之类写进页面
    assert(!cover || /^(\/uploads\/|https?:\/\/)/.test(cover), 400, '封面地址不合法', 'BAD_COVER');
    saved.coverImage = cover.slice(0, 255);
  }
  await db.query('UPDATE users SET settings = ? WHERE id = ?', [JSON.stringify({ ...DEFAULT_SETTINGS, ...saved }), req.user.id]);
  ok(res, { ...DEFAULT_SETTINGS, ...saved }, '通知偏好已保存');
}));

module.exports = router;
