'use strict';
const express = require('express');
const db = require('../db');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const sanitizeHtml = require('sanitize-html');
const cleanContent = (value) => sanitizeHtml(String(value || ''), {
  allowedTags: ['p','br','div','strong','b','em','i','blockquote','ol','ul','li'],
  allowedAttributes: {}
});
const router = express.Router();

const TARGET_TYPES = new Set(['destination', 'guide', 'post']);
const visibleTarget = {
  destination: "SELECT id FROM destinations WHERE id=? AND status='online'",
  guide: "SELECT id FROM guides WHERE id=? AND status='published'",
  post: "SELECT id FROM posts WHERE id=? AND status='published'"
};

/* ------------------------------------------------------------------ */
/*  收藏                                                               */
/* ------------------------------------------------------------------ */

/** GET /api/favorites?type=destination  我的收藏（带目标详情） */
router.get('/favorites', requireAuth, wrap(async (req, res) => {
  const type = req.query.type;
  const params = [req.user.id];
  let typeSql = '';
  if (type && TARGET_TYPES.has(type)) { typeSql = ' AND f.target_type = ?'; params.push(type); }

  const rows = await db.query(
    `SELECT f.id AS favorite_id, f.target_type, f.target_id, f.created_at,
            d.name AS dest_name, d.summary AS dest_summary, d.cover_image AS dest_cover,
            d.price_from AS dest_price, d.rating AS dest_rating, d.region AS dest_region,
            d.category AS dest_category, d.days_suggest AS dest_days,
            g.title AS guide_title, g.excerpt AS guide_excerpt, g.cover_image AS guide_cover,
            g.guide_type, g.days AS guide_days,
            p.title AS post_title, p.cover_image AS post_cover, p.tags AS post_tags,
            u.display_name AS post_author
     FROM favorites f
     LEFT JOIN destinations d ON f.target_type = 'destination' AND d.id = f.target_id AND d.status='online'
     LEFT JOIN guides g ON f.target_type = 'guide' AND g.id = f.target_id AND g.status='published'
     LEFT JOIN posts p ON f.target_type = 'post' AND p.id = f.target_id AND p.status='published'
     LEFT JOIN users u ON u.id = p.user_id
     WHERE f.user_id = ?${typeSql}
     ORDER BY f.created_at DESC`,
    params
  );
  ok(res, { total: rows.length, items: rows });
}));

/** POST /api/favorites  { targetType, targetId } */
router.post('/favorites', requireAuth, wrap(async (req, res) => {
  const targetType = String(req.body.targetType || '');
  const targetId = Number(req.body.targetId);
  assert(TARGET_TYPES.has(targetType), 400, '收藏类型不正确', 'BAD_TYPE');
  assert(targetId > 0, 400, '收藏目标不正确', 'BAD_TARGET');

  const target = await db.queryOne(visibleTarget[targetType], [targetId]);
  assert(target, 404, '要收藏的内容不存在', 'NOT_FOUND');

  await db.query(
    'INSERT INTO favorites (user_id, target_type, target_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE created_at = created_at',
    [req.user.id, targetType, targetId]
  );
  ok(res, { favorited: true }, '已加入收藏');
}));

/** DELETE /api/favorites/:type/:id */
router.delete('/favorites/:type/:id', requireAuth, wrap(async (req, res) => {
  const targetType = String(req.params.type);
  assert(TARGET_TYPES.has(targetType), 400, '收藏类型不正确', 'BAD_TYPE');
  await db.query('DELETE FROM favorites WHERE user_id = ? AND target_type = ? AND target_id = ?', [
    req.user.id, targetType, Number(req.params.id)
  ]);
  ok(res, { favorited: false }, '已取消收藏');
}));

/** POST /api/favorites/toggle  { targetType, targetId }  返回切换后的状态 */
router.post('/favorites/toggle', requireAuth, wrap(async (req, res) => {
  const targetType = String(req.body.targetType || '');
  const targetId = Number(req.body.targetId);
  assert(TARGET_TYPES.has(targetType), 400, '收藏类型不正确', 'BAD_TYPE');
  const exist = await db.queryOne(
    'SELECT id FROM favorites WHERE user_id = ? AND target_type = ? AND target_id = ?',
    [req.user.id, targetType, targetId]
  );
  if (exist) {
    await db.query('DELETE FROM favorites WHERE id = ?', [exist.id]);
    return ok(res, { favorited: false }, '已取消收藏');
  }
  const target = await db.queryOne(visibleTarget[targetType], [targetId]);
  assert(target, 404, '要收藏的内容不存在', 'NOT_FOUND');
  await db.query('INSERT INTO favorites (user_id, target_type, target_id) VALUES (?,?,?)', [
    req.user.id, targetType, targetId
  ]);
  ok(res, { favorited: true }, '已加入收藏');
}));

/* ------------------------------------------------------------------ */
/*  旅行记录（posts）                                                  */
/* ------------------------------------------------------------------ */

const POST_SELECT = `
  SELECT p.*, u.display_name AS author_name, u.avatar AS author_avatar,
         d.name AS destination_name,
         (SELECT COUNT(*) FROM comments c WHERE c.target_type = 'post' AND c.target_id = p.id AND c.status = 'visible') AS comment_count
  FROM posts p
  JOIN users u ON u.id = p.user_id
  LEFT JOIN destinations d ON d.id = p.destination_id`;

const shapePost = (p) => ({
  ...p,
  content: cleanContent(p.content),
  images: (() => { try { return JSON.parse(p.images || '[]'); } catch { return []; } })(),
  tagList: p.tags ? String(p.tags).split(',').filter(Boolean) : []
});

router.get('/posts', optionalAuth, wrap(async (req, res) => {
  const where = [];
  const params = [];
  const mine = req.query.mine === '1' || req.query.mine === 'true';

  if (mine) {
    assert(req.user, 401, '请先登录', 'UNAUTHORIZED');
    where.push('p.user_id = ?');
    params.push(req.user.id);
    if (req.query.status) { where.push('p.status = ?'); params.push(String(req.query.status)); }
  } else {
    where.push("p.status = 'published'");
  }
  if (req.query.destinationId) { where.push('p.destination_id = ?'); params.push(Number(req.query.destinationId)); }
  if (req.query.q) {
    where.push('(p.title LIKE ? OR p.content LIKE ? OR p.tags LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(30, Number(req.query.pageSize) || 12);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await db.queryOne(`SELECT COUNT(*) AS c FROM posts p ${whereSql}`, params);
  const rows = await db.query(
    `${POST_SELECT} ${whereSql} ORDER BY p.created_at DESC, p.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  ok(res, {
    total: totalRow.c,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(totalRow.c / pageSize)),
    items: rows.map(shapePost)
  });
}));

router.get('/posts/:id', optionalAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const post = await db.queryOne(`${POST_SELECT} WHERE p.id = ?`, [id]);
  assert(post, 404, '这篇记录不存在', 'NOT_FOUND');
  const isOwner = req.user && (req.user.id === post.user_id || req.user.role === 'admin');
  assert(post.status === 'published' || isOwner, 404, '这篇记录不存在', 'NOT_FOUND');

  if (post.status === 'published') await db.query('UPDATE posts SET views = views + 1 WHERE id = ?', [id]);
  const comments = await db.query(
    `SELECT c.*, u.display_name, u.avatar FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.target_type = 'post' AND c.target_id = ? AND c.status = 'visible' ORDER BY c.created_at ASC`,
    [id]
  );
  let favorited = false;
  if (req.user) {
    favorited = Boolean(await db.queryOne(
      "SELECT id FROM favorites WHERE user_id = ? AND target_type = 'post' AND target_id = ?",
      [req.user.id, id]
    ));
  }
  ok(res, { ...shapePost(post), comments, favorited, isOwner: Boolean(isOwner) });
}));

/** POST /api/posts  发布 / 存草稿 */
router.post('/posts', requireAuth, wrap(async (req, res) => {
  const title = String(req.body.title || '').trim();
  const content = cleanContent(req.body.content).trim();
  const status = req.body.status === 'draft' ? 'draft' : 'published';
  assert(title.length >= 2, 400, '标题至少 2 个字', 'BAD_TITLE');
  if (status === 'published') assert(content.length >= 10, 400, '正文至少 10 个字', 'BAD_CONTENT');

  const images = Array.isArray(req.body.images) ? req.body.images.slice(0, 10).map(String) : [];
  const tags = Array.isArray(req.body.tags) ? req.body.tags.slice(0, 6).join(',') : String(req.body.tags || '').slice(0, 200);
  const destinationId = req.body.destinationId ? Number(req.body.destinationId) : null;

  const result = await db.query(
    'INSERT INTO posts (user_id, title, content, destination_id, tags, cover_image, images, status) VALUES (?,?,?,?,?,?,?,?)',
    [req.user.id, title.slice(0, 140), content, destinationId, tags, images[0] || null, JSON.stringify(images), status]
  );
  const post = await db.queryOne(`${POST_SELECT} WHERE p.id = ?`, [result.insertId]);
  ok(res, shapePost(post), status === 'draft' ? '草稿已保存' : '发布成功');
}));

/** PUT /api/posts/:id */
router.put('/posts/:id', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const post = await db.queryOne('SELECT * FROM posts WHERE id = ?', [id]);
  assert(post, 404, '这篇记录不存在', 'NOT_FOUND');
  assert(post.user_id === req.user.id || req.user.role === 'admin', 403, '只能编辑自己的记录', 'FORBIDDEN');

  const fields = [];
  const params = [];
  if (req.body.title !== undefined) { fields.push('title = ?'); params.push(String(req.body.title).slice(0, 140)); }
  if (req.body.content !== undefined) { fields.push('content = ?'); params.push(cleanContent(req.body.content)); }
  if (req.body.destinationId !== undefined) {
    fields.push('destination_id = ?');
    params.push(req.body.destinationId ? Number(req.body.destinationId) : null);
  }
  if (req.body.tags !== undefined) {
    fields.push('tags = ?');
    params.push(Array.isArray(req.body.tags) ? req.body.tags.join(',') : String(req.body.tags));
  }
  if (req.body.images !== undefined) {
    const images = Array.isArray(req.body.images) ? req.body.images.slice(0, 10) : [];
    fields.push('images = ?');
    params.push(JSON.stringify(images));
    fields.push('cover_image = ?');
    params.push(images[0] || null);
  }
  if (req.body.status !== undefined) {
    assert(['draft', 'published', 'hidden'].includes(req.body.status), 400, '状态不正确', 'BAD_STATUS');
    fields.push('status = ?');
    params.push(req.body.status);
  }
  assert(fields.length, 400, '没有需要更新的内容', 'EMPTY');
  params.push(id);
  await db.query(`UPDATE posts SET ${fields.join(', ')} WHERE id = ?`, params);
  const updated = await db.queryOne(`${POST_SELECT} WHERE p.id = ?`, [id]);
  ok(res, shapePost(updated), '已保存');
}));

router.delete('/posts/:id', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const post = await db.queryOne('SELECT * FROM posts WHERE id = ?', [id]);
  assert(post, 404, '这篇记录不存在', 'NOT_FOUND');
  assert(post.user_id === req.user.id || req.user.role === 'admin', 403, '只能删除自己的记录', 'FORBIDDEN');
  await db.query('DELETE FROM posts WHERE id = ?', [id]);
  ok(res, null, '已删除');
}));

router.post('/posts/:id/comments', requireAuth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const content = String(req.body.content || '').trim();
  assert(content.length >= 2, 400, '评论内容太短', 'BAD_CONTENT');
  const post = await db.queryOne("SELECT id FROM posts WHERE id = ? AND status='published'", [id]);
  assert(post, 404, '这篇记录不存在', 'NOT_FOUND');
  const inserted = await db.query(
    "INSERT INTO comments (user_id, target_type, target_id, content) VALUES (?, 'post', ?, ?)",
    [req.user.id, id, content.slice(0, 500)]
  );
  const row = await db.queryOne(
    'SELECT c.*, u.display_name, u.avatar FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?',
    [inserted.insertId]
  );
  ok(res, row, '评论已发布');
}));

module.exports = router;
