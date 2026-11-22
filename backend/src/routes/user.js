'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ok, wrap } = require('../utils/http');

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

  const [fav, posts, comments, upcoming] = await Promise.all([
    db.queryOne('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?', [req.user.id]),
    db.queryOne('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?', [req.user.id]),
    db.queryOne('SELECT COUNT(*) AS c FROM comments WHERE user_id = ?', [req.user.id]),
    db.queryOne(
      `SELECT COUNT(*) AS c FROM orders WHERE user_id = ? AND status = 'paid' AND (check_in IS NULL OR check_in >= CURDATE())`,
      [req.user.id]
    )
  ]);

  ok(res, {
    totalOrders,
    byStatus,
    upcoming: Number(upcoming.c),
    favorites: Number(fav.c),
    posts: Number(posts.c),
    comments: Number(comments.c),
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

module.exports = router;
