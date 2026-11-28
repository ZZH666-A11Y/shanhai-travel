'use strict';
const express = require('express');
const db = require('../db');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const router = express.Router();

/* ------------------------------------------------------------------ */
/*  目的地                                                             */
/* ------------------------------------------------------------------ */

/** GET /api/destinations  列表（支持地区 / 类别 / 关键字 / 日期 / 排序 / 分页） */
router.get('/destinations', optionalAuth, wrap(async (req, res) => {
  const { region, category, q, sort } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(24, Number(req.query.pageSize) || 6);
  const from = req.query.from || null;
  const to = req.query.to || null;

  const where = ["status = 'online'"];
  const params = [];
  if (region && region !== 'all') { where.push('region = ?'); params.push(region); }
  if (category && category !== 'all') { where.push('category = ?'); params.push(category); }
  if (q) {
    where.push('(name LIKE ? OR summary LIKE ? OR subtitle LIKE ? OR description LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  // 日期：目的地可预订区间需覆盖所选出发日
  if (from) { where.push('(date_to IS NULL OR date_to >= ?)'); params.push(from); }
  if (to) { where.push('(date_from IS NULL OR date_from <= ?)'); params.push(to); }

  let order = 'featured DESC, sort_order ASC, id ASC';
  if (sort === 'rating') order = 'rating DESC, review_count DESC';
  if (sort === 'price') order = 'price_from ASC';

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const totalRow = await db.queryOne(`SELECT COUNT(*) AS c FROM destinations ${whereSql}`, params);
  const total = totalRow.c;
  const list = await db.query(
    `SELECT * FROM destinations ${whereSql} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );

  let favSet = new Set();
  if (req.user) {
    const rows = await db.query(
      "SELECT target_id FROM favorites WHERE user_id = ? AND target_type = 'destination'",
      [req.user.id]
    );
    favSet = new Set(rows.map((r) => r.target_id));
  }

  ok(res, {
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    items: list.map((d) => ({ ...d, favorited: favSet.has(d.id) }))
  });
}));

/** GET /api/destinations/:id  详情（相册 / 门票 / 体验 / 套餐 / 评论） */
router.get('/destinations/:id', optionalAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const dest = await db.queryOne("SELECT * FROM destinations WHERE id = ? AND status='online'", [id]);
  assert(dest, 404, '目的地不存在', 'NOT_FOUND');

  const [images, tickets, experiences, packages, comments, related] = await Promise.all([
    db.query('SELECT * FROM destination_images WHERE destination_id = ? ORDER BY sort_order', [id]),
    db.query("SELECT * FROM tickets WHERE destination_id = ? AND status = 'online' ORDER BY price", [id]),
    db.query('SELECT * FROM experiences WHERE destination_id = ? ORDER BY price', [id]),
    db.query("SELECT * FROM packages WHERE destination_id = ? AND status = 'online'", [id]),
    db.query(
      `SELECT c.*, u.display_name, u.avatar FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.target_type = 'destination' AND c.target_id = ? AND c.status = 'visible'
       ORDER BY c.created_at DESC LIMIT 50`,
      [id]
    ),
    db.query(
      "SELECT id, name, subtitle, cover_image, price_from, rating, days_suggest FROM destinations WHERE id <> ? AND status = 'online' ORDER BY RAND() LIMIT 3",
      [id]
    )
  ]);

  let favorited = false;
  if (req.user) {
    const fav = await db.queryOne(
      "SELECT id FROM favorites WHERE user_id = ? AND target_type = 'destination' AND target_id = ?",
      [req.user.id, id]
    );
    favorited = Boolean(fav);
  }

  ok(res, { ...dest, images, tickets, experiences, packages, comments, related, favorited });
}));

/** POST /api/destinations/:id/comments  发表评论 / 评分 */
router.post('/destinations/:id/comments', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const content = String(req.body.content || '').trim();
  const rating = req.body.rating == null ? null : Number(req.body.rating);
  assert(rating === null || (Number.isInteger(rating) && rating >= 1 && rating <= 5), 400, '评分须为 1 至 5 的整数', 'BAD_RATING');
  assert(content.length >= 2, 400, '评论内容太短', 'BAD_CONTENT');
  const inserted = await db.withTransaction(async conn => {
    const [[dest]] = await conn.execute("SELECT id FROM destinations WHERE id=? AND status='online' FOR UPDATE", [id]);
    assert(dest, 404, '目的地不存在', 'NOT_FOUND');
    const [result] = await conn.execute(
      "INSERT INTO comments (user_id, target_type, target_id, rating, content) VALUES (?, 'destination', ?, ?, ?)",
      [req.user.id, id, rating, content.slice(0, 500)]
    );
    await conn.execute(
      `UPDATE destinations SET review_count=review_count+1, rating=COALESCE(
        (SELECT AVG(rating) FROM comments WHERE target_type='destination' AND target_id=? AND status='visible'), rating)
       WHERE id=?`, [id, id]
    );
    return result;
  });
  const row = await db.queryOne(
    `SELECT c.*, u.display_name, u.avatar FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
    [inserted.insertId]
  );
  ok(res, row, '评论已发布');
}));

/* ------------------------------------------------------------------ */
/*  攻略 / 游记                                                        */
/* ------------------------------------------------------------------ */

router.get('/guides', optionalAuth, wrap(async (req, res) => {
  const { type, q } = req.query;
  const where = ["g.status = 'published'"];
  const params = [];
  if (type && type !== 'all') { where.push('g.guide_type = ?'); params.push(type); }
  if (q) {
    where.push('(g.title LIKE ? OR g.excerpt LIKE ? OR g.content LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (req.query.destinationId) { where.push('g.destination_id = ?'); params.push(Number(req.query.destinationId)); }

  const list = await db.query(
    `SELECT g.id, g.title, g.guide_type, g.excerpt, g.cover_image, g.days, g.read_count, g.like_count,
            g.created_at, g.destination_id, d.name AS destination_name, u.display_name AS author_name, u.avatar AS author_avatar
     FROM guides g
     LEFT JOIN users u ON u.id = g.author_id
     LEFT JOIN destinations d ON d.id = g.destination_id
     WHERE ${where.join(' AND ')}
     ORDER BY g.created_at DESC, g.id DESC LIMIT 60`,
    params
  );
  ok(res, { total: list.length, items: list });
}));

router.get('/guides/:id', optionalAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const guide = await db.queryOne(
    `SELECT g.*, u.display_name AS author_name, u.avatar AS author_avatar, d.name AS destination_name
     FROM guides g
     LEFT JOIN users u ON u.id = g.author_id
     LEFT JOIN destinations d ON d.id = g.destination_id
     WHERE g.id = ? AND g.status='published'`,
    [id]
  );
  assert(guide, 404, '这篇攻略不存在', 'NOT_FOUND');
  await db.query('UPDATE guides SET read_count = read_count + 1 WHERE id = ?', [id]);
  const comments = await db.query(
    `SELECT c.*, u.display_name, u.avatar FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.target_type = 'guide' AND c.target_id = ? AND c.status = 'visible' ORDER BY c.created_at DESC`,
    [id]
  );
  const favorited = req.user && await db.queryOne("SELECT id FROM favorites WHERE user_id=? AND target_type='guide' AND target_id=?", [req.user.id, id]);
  ok(res, { ...guide, favorited: Boolean(favorited), read_count: guide.read_count + 1, comments });
}));

router.post('/guides/:id/comments', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const content = String(req.body.content || '').trim();
  assert(content.length >= 2, 400, '评论内容太短', 'BAD_CONTENT');
  const guide = await db.queryOne("SELECT id FROM guides WHERE id=? AND status='published'", [id]);
  assert(guide, 404, '这篇攻略不存在', 'NOT_FOUND');
  const inserted = await db.query(
    "INSERT INTO comments (user_id, target_type, target_id, content) VALUES (?, 'guide', ?, ?)",
    [req.user.id, id, content.slice(0, 500)]
  );
  const row = await db.queryOne(
    'SELECT c.*, u.display_name, u.avatar FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?',
    [inserted.insertId]
  );
  ok(res, row, '评论已发布');
}));

/* ------------------------------------------------------------------ */
/*  预订目录：套餐 / 酒店 / 房型 / 附加服务                             */
/* ------------------------------------------------------------------ */

router.get('/catalog', wrap(async (_req, res) => {
  const [packages, hotels, rooms, addons, tickets, destinations] = await Promise.all([
    db.query(
      `SELECT p.*, d.name AS destination_name FROM packages p JOIN destinations d ON d.id = p.destination_id
       WHERE p.status = 'online' AND d.status='online' ORDER BY p.id`
    ),
    db.query("SELECT * FROM hotels WHERE status = 'online' ORDER BY id"),
    db.query('SELECT * FROM hotel_rooms ORDER BY hotel_id, price'),
    db.query("SELECT * FROM addons WHERE status = 'online' ORDER BY id"),
    db.query(
      `SELECT t.*, d.name AS destination_name FROM tickets t JOIN destinations d ON d.id = t.destination_id
       WHERE t.status = 'online' AND d.status='online' ORDER BY t.id`
    ),
    db.query("SELECT id, name, TRIM(SUBSTRING_INDEX(name, '·', 1)) AS city, price_from, cover_image FROM destinations WHERE status = 'online' ORDER BY sort_order")
  ]);
  ok(res, { packages, hotels, rooms, addons, tickets, destinations });
}));

/* ------------------------------------------------------------------ */
/*  首页推荐位                                                         */
/* ------------------------------------------------------------------ */

router.get('/home', optionalAuth, wrap(async (req, res) => {
  const [destinations, guides, notices, stats] = await Promise.all([
    db.query(
      `SELECT * FROM destinations WHERE status = 'online' ORDER BY featured DESC, sort_order ASC LIMIT 8`
    ),
    db.query(
      `SELECT g.id, g.title, g.guide_type, g.excerpt, g.cover_image, g.days, g.read_count, u.display_name AS author_name, d.name AS destination_name
       FROM guides g LEFT JOIN users u ON u.id = g.author_id LEFT JOIN destinations d ON d.id = g.destination_id
       WHERE g.status = 'published' ORDER BY g.read_count DESC LIMIT 3`
    ),
    db.query("SELECT * FROM notices WHERE status = 'online' ORDER BY id DESC LIMIT 3"),
    db.query(
      `SELECT (SELECT COUNT(*) FROM destinations WHERE status='online') AS destinationCount,
              (SELECT COUNT(*) FROM guides WHERE status='published') AS guideCount,
              (SELECT COUNT(*) FROM posts WHERE status='published') AS postCount,
              (SELECT COUNT(*) FROM orders) AS orderCount`
    )
  ]);

  let favorites = [];
  if (req.user) {
    favorites = await db.query(
      `SELECT f.target_type, f.target_id FROM favorites f WHERE f.user_id = ? ORDER BY f.created_at DESC LIMIT 20`,
      [req.user.id]
    );
  }

  // 已登录：把收藏过的目的地排到前面，作为“个性化推荐”的可解释依据
  let items = destinations;
  if (req.user && favorites.length) {
    const favIds = new Set(favorites.filter((f) => f.target_type === 'destination').map((f) => f.target_id));
    items = [...destinations].sort((a, b) => Number(favIds.has(b.id)) - Number(favIds.has(a.id)));
  }

  ok(res, {
    destinations: items,
    guides,
    notices,
    stats: stats[0],
    favorites,
    personalized: Boolean(req.user && favorites.length)
  });
}));

/* ------------------------------------------------------------------ */
/*  智能旅行助手（本地规则引擎，替代原型里的“即将上线”）                */
/* ------------------------------------------------------------------ */

router.post('/ai/plan', wrap(async (req, res) => {
  const message = String(req.body.message || '').trim();
  assert(message, 400, '请先描述你的旅行想法', 'EMPTY');

  const days = Number(req.body.days) || (/(\d+)\s*天/.exec(message) ? Number(/(\d+)\s*天/.exec(message)[1]) : 3);
  const keywords = [
    { key: '海', words: ['海', '岛', '海边', '潜水', '沙滩'], category: 'island' },
    { key: '山野', words: ['山', '徒步', '森林', '草原', '露营'], category: 'outdoor' },
    { key: '人文', words: ['古城', '古镇', '人文', '历史', '寺庙', '博物馆'], category: 'culture' },
    { key: '自然', words: ['湖', '风景', '自然', '摄影', '秋色'], category: 'nature' }
  ];
  const matched = keywords.find((k) => k.words.some((w) => message.includes(w)));
  const where = ["status = 'online'"];
  const params = [];
  if (matched) { where.push('category = ?'); params.push(matched.category); }
  if (message.includes('便宜') || message.includes('预算')) where.push('price_from <= 1500');

  const picks = await db.query(
    `SELECT id, name, region, category, summary, price_from, days_suggest, cover_image, rating
     FROM destinations WHERE ${where.join(' AND ')} ORDER BY rating DESC, review_count DESC LIMIT 3`,
    params
  );

  const plan = picks.map((p, index) => ({
    destination: p,
    dayStart: index === 0 ? 1 : null,
    suggestion: `建议在 ${p.name.split(' ')[0]} 安排 ${p.days_suggest || `${days} 天`}，人均预算约 ¥${Number(p.price_from).toFixed(0)} 起。`
  }));

  ok(res, {
    reply: picks.length
      ? `根据你说的「${message.slice(0, 40)}」，我挑了 ${picks.length} 个方向。${matched ? `判断你更喜欢${matched.key}类目的地。` : ''}可以先看这些，再决定要不要拆成 ${days} 天。`
      : '暂时没有完全匹配的目的地，换个说法试试，比如“想去看海，四天，预算三千”。',
    days,
    plans: plan
  });
}));

module.exports = router;
