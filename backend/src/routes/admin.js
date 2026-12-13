'use strict';
const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const admin = express.Router();
admin.use(requireAdmin);

/* ------------------------------------------------------------------ */
/*  总览                                                               */
/* ------------------------------------------------------------------ */

admin.get('/overview', wrap(async (_req, res) => {
  const [counts, revenue, recentOrders, recentUsers] = await Promise.all([
    db.queryOne(`SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM destinations) AS destinations,
        (SELECT COUNT(*) FROM guides) AS guides,
        (SELECT COUNT(*) FROM posts) AS posts,
        (SELECT COUNT(*) FROM comments) AS comments,
        (SELECT COUNT(*) FROM orders) AS orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'pending') AS pendingOrders`),
    db.queryOne(`SELECT
        COALESCE(SUM(CASE WHEN status = 'paid' THEN amount END), 0) AS paidAmount,
        COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 END), 0) AS paidCount,
        COALESCE(AVG(CASE WHEN status = 'paid' THEN amount END), 0) AS avgAmount FROM orders`),
    db.query(
      `SELECT o.id, o.order_no, o.title, o.amount, o.status, o.created_at, u.display_name
       FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.created_at DESC, o.id DESC LIMIT 8`
    ),
    db.query('SELECT id, username, display_name, avatar, role, created_at FROM users ORDER BY id DESC LIMIT 6')
  ]);
  ok(res, {
    counts,
    revenue: {
      paidAmount: Number(revenue.paidAmount),
      paidCount: Number(revenue.paidCount),
      avgAmount: Number(Number(revenue.avgAmount).toFixed(2)),
      note: '金额为模拟支付累计，不涉及真实资金'
    },
    recentOrders,
    recentUsers
  });
}));

/* ------------------------------------------------------------------ */
/*  用户管理                                                           */
/* ------------------------------------------------------------------ */

admin.get('/users', wrap(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.q) {
    where = 'WHERE username LIKE ? OR display_name LIKE ? OR email LIKE ?';
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Number(req.query.pageSize) || 20);
  const totalRow = await db.queryOne(`SELECT COUNT(*) AS c FROM users u ${where}`, params);
  const rows = await db.query(
    `SELECT u.id, u.username, u.display_name, u.avatar, u.email, u.city, u.role, u.status, u.created_at, u.last_login_at,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count,
            (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS post_count
     FROM users u ${where} ORDER BY u.id ASC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  ok(res, { total: totalRow.c, page, pageSize, pages: Math.max(1, Math.ceil(totalRow.c / pageSize)), items: rows });
}));

admin.put('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  assert(id !== req.user.id, 400, '不能修改自己的角色或状态', 'SELF_EDIT');
  const fields = [];
  const params = [];
  if (req.body.role !== undefined) {
    assert(['user', 'admin'].includes(req.body.role), 400, '角色不正确', 'BAD_ROLE');
    fields.push('role = ?'); params.push(req.body.role);
  }
  if (req.body.status !== undefined) {
    assert(['active', 'banned'].includes(req.body.status), 400, '状态不正确', 'BAD_STATUS');
    fields.push('status = ?'); params.push(req.body.status);
  }
  assert(fields.length, 400, '没有需要更新的内容', 'EMPTY');
  params.push(id);
  // 事务内再确认调用者仍是有效管理员，避免被降权后仍能改人（服务器版原有行为）
  await db.withTransaction(async conn => {
    const [admins] = await conn.execute("SELECT id FROM users WHERE role='admin' AND status='active' ORDER BY id FOR UPDATE");
    assert(admins.some(user => user.id === req.user.id), 403, '需要有效管理员权限', 'FORBIDDEN');
    const [result] = await conn.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
    assert(result.affectedRows, 404, '用户不存在', 'NOT_FOUND');
  });
  ok(res, null, '用户已更新');
}));

/* ------------------------------------------------------------------ */
/*  目的地 CRUD                                                        */
/* ------------------------------------------------------------------ */

admin.get('/destinations', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Number(req.query.pageSize) || 20);
  const params = [];
  let where = '';
  if (req.query.q) {
    where = 'WHERE d.name LIKE ? OR d.slug LIKE ? OR d.subtitle LIKE ?';
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }
  const totalRow = await db.queryOne(`SELECT COUNT(*) AS c FROM destinations d ${where}`, params);
  const rows = await db.query(
    `SELECT d.*,
            (SELECT COUNT(*) FROM tickets t WHERE t.destination_id = d.id) AS ticket_count,
            (SELECT COUNT(*) FROM favorites f WHERE f.target_type = 'destination' AND f.target_id = d.id) AS favorite_count
     FROM destinations d ${where} ORDER BY d.sort_order, d.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  ok(res, { total: totalRow.c, page, pageSize, pages: Math.max(1, Math.ceil(totalRow.c / pageSize)), items: rows });
}));

admin.post('/destinations', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  assert(name.length >= 2, 400, '目的地名称至少 2 个字', 'BAD_NAME');
  const slug = String(req.body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 60) || `dest-${Date.now()}`;
  const fields = {
    slug, name,
    subtitle: req.body.subtitle || null,
    region: req.body.region || 'southwest',
    category: req.body.category || 'nature',
    summary: req.body.summary || null,
    description: req.body.description || null,
    price_from: Number(req.body.priceFrom) || 0,
    days_suggest: req.body.daysSuggest || null,
    best_months: req.body.bestMonths || null,
    badge: req.body.badge || null,
    cover_image: req.body.coverImage || null,
    theme_color: req.body.themeColor || '#76958A',
    featured: req.body.featured ? 1 : 0,
    status: req.body.status === 'offline' ? 'offline' : 'online',
    sort_order: Number(req.body.sortOrder) || 99
  };
  const cols = Object.keys(fields);
  const result = await db.query(
    `INSERT INTO destinations (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
    Object.values(fields)
  );
  const row = await db.queryOne('SELECT * FROM destinations WHERE id = ?', [result.insertId]);
  ok(res, row, '目的地已创建');
}));

admin.put('/destinations/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const exist = await db.queryOne('SELECT id FROM destinations WHERE id = ?', [id]);
  assert(exist, 404, '目的地不存在', 'NOT_FOUND');

  const map = {
    name: 'name', subtitle: 'subtitle', region: 'region', category: 'category', summary: 'summary',
    description: 'description', priceFrom: 'price_from', daysSuggest: 'days_suggest',
    bestMonths: 'best_months', badge: 'badge', coverImage: 'cover_image', themeColor: 'theme_color',
    featured: 'featured', status: 'status', sortOrder: 'sort_order'
  };
  const fields = [];
  const params = [];
  for (const [key, col] of Object.entries(map)) {
    if (req.body[key] !== undefined) {
      fields.push(`${col} = ?`);
      params.push(key === 'featured' ? (req.body[key] ? 1 : 0) : req.body[key]);
    }
  }
  assert(fields.length, 400, '没有需要更新的内容', 'EMPTY');
  params.push(id);
  await db.query(`UPDATE destinations SET ${fields.join(', ')} WHERE id = ?`, params);
  ok(res, await db.queryOne('SELECT * FROM destinations WHERE id = ?', [id]), '目的地已更新');
}));

admin.delete('/destinations/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  await db.withTransaction(async conn => {
    const [[dest]] = await conn.execute('SELECT id FROM destinations WHERE id=? FOR UPDATE', [id]);
    assert(dest, 404, '目的地不存在', 'NOT_FOUND');
    const [[order]] = await conn.execute('SELECT id FROM orders WHERE destination_id=? LIMIT 1', [id]);
    assert(!order, 409, '该目的地已有订单，不能删除；可以改为下线', 'IN_USE');
    await conn.execute("DELETE FROM favorites WHERE target_type='destination' AND target_id=?", [id]);
    await conn.execute("DELETE FROM comments WHERE target_type='destination' AND target_id=?", [id]);
    await conn.execute('DELETE FROM destinations WHERE id=?', [id]);
  });
  ok(res, null, '目的地已删除');
}));

/* ------------------------------------------------------------------ */
/*  内容管理：攻略 / 游记 / 用户发布记录                                */
/* ------------------------------------------------------------------ */

admin.get('/guides', wrap(async (_req, res) => {
  const rows = await db.query(
    `SELECT g.*, u.display_name AS author_name, d.name AS destination_name,
            (SELECT COUNT(*) FROM comments c WHERE c.target_type = 'guide' AND c.target_id = g.id) AS comment_count
     FROM guides g LEFT JOIN users u ON u.id = g.author_id LEFT JOIN destinations d ON d.id = g.destination_id
     ORDER BY g.created_at DESC`
  );
  ok(res, { total: rows.length, items: rows });
}));

admin.put('/guides/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const exist = await db.queryOne('SELECT * FROM guides WHERE id = ?', [id]);
  assert(exist, 404, '攻略不存在', 'NOT_FOUND');

  const fields = [];
  const params = [];
  if (req.body.title !== undefined) {
    const title = String(req.body.title).trim();
    assert(title.length >= 2, 400, '标题至少 2 个字', 'BAD_TITLE');
    fields.push('title = ?');
    params.push(title.slice(0, 140));
  }
  if (req.body.excerpt !== undefined) { fields.push('excerpt = ?'); params.push(String(req.body.excerpt).slice(0, 255)); }
  if (req.body.content !== undefined) { fields.push('content = ?'); params.push(String(req.body.content)); }
  if (req.body.days !== undefined) { fields.push('days = ?'); params.push(String(req.body.days).slice(0, 30)); }
  if (req.body.coverImage !== undefined) { fields.push('cover_image = ?'); params.push(String(req.body.coverImage).slice(0, 255) || null); }
  if (req.body.guideType !== undefined) {
    assert(['guide', 'story'].includes(req.body.guideType), 400, '类型不正确', 'BAD_TYPE');
    fields.push('guide_type = ?');
    params.push(req.body.guideType);
  }
  if (req.body.destinationId !== undefined) {
    fields.push('destination_id = ?');
    params.push(req.body.destinationId ? Number(req.body.destinationId) : null);
  }
  if (req.body.status !== undefined) {
    assert(['published', 'hidden'].includes(req.body.status), 400, '状态不正确', 'BAD_STATUS');
    fields.push('status = ?');
    params.push(req.body.status);
  }
  // 推荐位是独立字段，绝不能拿 like_count 当计数器（缺陷 U58）
  if (req.body.featured !== undefined) {
    fields.push('featured = ?');
    params.push(req.body.featured ? 1 : 0);
  }
  assert(fields.length, 400, '没有需要更新的内容', 'EMPTY');
  params.push(id);
  await db.query(`UPDATE guides SET ${fields.join(', ')} WHERE id = ?`, params);
  ok(res, await db.queryOne('SELECT * FROM guides WHERE id = ?', [id]), '攻略已更新');
}));

admin.delete('/guides/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM guides WHERE id = ?', [Number(req.params.id)]);
  ok(res, null, '攻略已删除');
}));

admin.get('/posts', wrap(async (_req, res) => {
  const rows = await db.query(
    `SELECT p.id, p.title, p.status, p.views, p.tags, p.created_at, u.display_name AS author_name, d.name AS destination_name
     FROM posts p JOIN users u ON u.id = p.user_id LEFT JOIN destinations d ON d.id = p.destination_id
     ORDER BY p.created_at DESC`
  );
  ok(res, { total: rows.length, items: rows });
}));

admin.put('/posts/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  assert(['draft', 'published', 'hidden'].includes(req.body.status), 400, '状态不正确', 'BAD_STATUS');
  await db.query('UPDATE posts SET status = ? WHERE id = ?', [req.body.status, id]);
  ok(res, null, '记录已更新');
}));

admin.delete('/posts/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM posts WHERE id = ?', [Number(req.params.id)]);
  ok(res, null, '记录已删除');
}));

/* ------------------------------------------------------------------ */
/*  公告                                                               */
/* ------------------------------------------------------------------ */

admin.get('/notices', wrap(async (_req, res) => {
  ok(res, { items: await db.query('SELECT * FROM notices ORDER BY id DESC') });
}));

admin.post('/notices', wrap(async (req, res) => {
  const title = String(req.body.title || '').trim();
  assert(title.length >= 2, 400, '公告标题太短', 'BAD_TITLE');
  const result = await db.query('INSERT INTO notices (title, content, level, status) VALUES (?,?,?,?)', [
    title.slice(0, 120),
    String(req.body.content || '').slice(0, 500),
    req.body.level === 'warn' ? 'warn' : 'info',
    req.body.status === 'offline' ? 'offline' : 'online'
  ]);
  ok(res, await db.queryOne('SELECT * FROM notices WHERE id = ?', [result.insertId]), '公告已发布');
}));

admin.put('/notices/:id', wrap(async (req, res) => {
  const fields = [];
  const params = [];
  if (req.body.title !== undefined) { fields.push('title = ?'); params.push(String(req.body.title).slice(0, 120)); }
  if (req.body.content !== undefined) { fields.push('content = ?'); params.push(String(req.body.content).slice(0, 500)); }
  if (req.body.status !== undefined) { fields.push('status = ?'); params.push(req.body.status); }
  assert(fields.length, 400, '没有需要更新的内容', 'EMPTY');
  params.push(Number(req.params.id));
  await db.query(`UPDATE notices SET ${fields.join(', ')} WHERE id = ?`, params);
  ok(res, null, '公告已更新');
}));

admin.delete('/notices/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM notices WHERE id = ?', [Number(req.params.id)]);
  ok(res, null, '公告已删除');
}));

/* ------------------------------------------------------------------ */
/*  数据看板                                                           */
/* ------------------------------------------------------------------ */

const insights = express.Router();
// 经营数据只对管理员开放（缺陷 U53 / X2：之前一路漏挂权限检查）
insights.use(requireAdmin);

insights.get('/overview', wrap(async (req, res) => {
  const range = [7, 30, 90].includes(Number(req.query.range)) ? Number(req.query.range) : 30;

  const [daily, category, region, totals, topDestinations, health] = await Promise.all([
    db.query(
      `SELECT DATE(created_at) AS d, COUNT(*) AS views FROM page_views
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) GROUP BY DATE(created_at)`,
      [range]
    ),
    // 所有板块都按所选时间窗过滤（缺陷 U55：之前只有趋势图跟着变）
    db.query(
      `SELECT d.category, COUNT(DISTINCT d.id) AS destinations,
              COALESCE(SUM(CASE WHEN o.status='paid' THEN o.amount END), 0) AS amount,
              COUNT(o.id) AS orders
       FROM destinations d
       LEFT JOIN orders o ON o.destination_id = d.id AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY d.category`,
      [range]
    ),
    db.query(
      `SELECT d.region, COUNT(DISTINCT d.id) AS destinations, COUNT(o.id) AS orders,
              COALESCE(SUM(CASE WHEN o.status='paid' THEN o.amount END), 0) AS amount
       FROM destinations d
       LEFT JOIN orders o ON o.destination_id = d.id AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY d.region ORDER BY amount DESC`,
      [range]
    ),
    db.queryOne(
      `SELECT (SELECT COUNT(*) FROM page_views WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS views,
              (SELECT COUNT(*) FROM orders WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS orders,
              (SELECT COALESCE(SUM(amount),0) FROM orders WHERE status='paid' AND created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)) AS amount,
              (SELECT COUNT(*) FROM users) AS users`,
      [range, range, range]
    ),
    db.query(
      `SELECT d.id, d.name, d.cover_image, d.rating, COUNT(o.id) AS orders,
              COALESCE(SUM(CASE WHEN o.status='paid' THEN o.amount END),0) AS amount
       FROM destinations d
       LEFT JOIN orders o ON o.destination_id = d.id AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY d.id ORDER BY orders DESC, amount DESC LIMIT 6`,
      [range]
    ),
    // 内容健康度用真实评论状态计算，不再写死 1,284 / 37 / 96.2%（缺陷 U54）
    db.queryOne(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(status = 'hidden'), 0) AS hidden,
              COALESCE(SUM(status = 'visible'), 0) AS visible
       FROM comments`
    )
  ]);

  // 订单按天聚合（与访问量合并成一条时间序列）
  const orderDaily = await db.query(
    `SELECT DATE(created_at) AS d, COUNT(*) AS orders, COALESCE(SUM(CASE WHEN status='paid' THEN amount END),0) AS amount
     FROM orders WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) GROUP BY DATE(created_at)`,
    [range]
  );
  const viewMap = new Map(daily.map((r) => [String(r.d).slice(0, 10), Number(r.views)]));
  const orderMap = new Map(orderDaily.map((r) => [String(r.d).slice(0, 10), r]));

  const series = [];
  for (let i = range - 1; i >= 0; i -= 1) {
    const date = new Date(Date.now() - i * 86400000);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const o = orderMap.get(key);
    series.push({
      date: key,
      views: viewMap.get(key) || 0,
      orders: o ? Number(o.orders) : 0,
      amount: o ? Number(o.amount) : 0
    });
  }

  ok(res, {
    range,
    series,
    category: category.map((c) => ({ ...c, amount: Number(c.amount), orders: Number(c.orders) })),
    region: region.map((r) => ({ ...r, amount: Number(r.amount), orders: Number(r.orders) })),
    totals: {
      views: Number(totals.views),
      orders: Number(totals.orders),
      amount: Number(totals.amount),
      users: Number(totals.users)
    },
    topDestinations: topDestinations.map((d) => ({ ...d, amount: Number(d.amount), orders: Number(d.orders) })),
    contentHealth: {
      total: Number(health.total || 0),
      hidden: Number(health.hidden || 0),
      visible: Number(health.visible || 0),
      passRate: Number(health.total) ? Number(((Number(health.visible) / Number(health.total)) * 100).toFixed(1)) : 100
    },
    note: '所有金额均为模拟支付统计，不涉及真实交易'
  });
}));

module.exports = { admin, insights };
