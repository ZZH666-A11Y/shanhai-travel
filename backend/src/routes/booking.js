'use strict';
/**
 * 预订与订单。
 *
 * 重要：这里的“支付”全部是**模拟流程** —— 只把 orders.status 从 pending 改成 paid
 * 并记录 paid_at / pay_method，不会调用任何真实支付网关，也不会产生任何实际扣款。
 */
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const router = express.Router();

const PAY_METHODS = new Set(['mock-alipay', 'mock-wechat', 'mock-card', 'mock-balance']);

function makeOrderNo() {
  const d = new Date();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const rand = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  return `SH${stamp}${rand}`;
}

const ORDER_SELECT = `
  SELECT o.*, d.name AS destination_name, d.cover_image AS destination_cover
  FROM orders o LEFT JOIN destinations d ON d.id = o.destination_id`;

/** GET /api/orders?status=  我的订单 */
router.get('/orders', requireAuth, wrap(async (req, res) => {
  const params = [req.user.id];
  let extra = '';
  if (req.query.status && req.query.status !== 'all') {
    assert(['pending', 'paid', 'cancelled', 'refunded'].includes(req.query.status), 400, '状态不正确', 'BAD_STATUS');
    extra = ' AND o.status = ?';
    params.push(req.query.status);
  }
  const orders = await db.query(
    `${ORDER_SELECT} WHERE o.user_id = ?${extra} ORDER BY o.created_at DESC, o.id DESC LIMIT 100`,
    params
  );
  const ids = orders.map((o) => o.id);
  let items = [];
  if (ids.length) {
    items = await db.query(
      `SELECT * FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
      ids
    );
  }
  const grouped = orders.map((o) => ({ ...o, items: items.filter((i) => i.order_id === o.id) }));
  ok(res, { total: grouped.length, items: grouped });
}));

/** GET /api/orders/:id */
router.get('/orders/:id', requireAuth, wrap(async (req, res) => {
  const order = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [Number(req.params.id)]);
  assert(order, 404, '订单不存在', 'NOT_FOUND');
  assert(order.user_id === req.user.id || req.user.role === 'admin', 403, '无权查看该订单', 'FORBIDDEN');
  const items = await db.query('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
  ok(res, { ...order, items });
}));

/** POST /api/orders  创建订单（待支付） */
router.post('/orders', requireAuth, wrap(async (req, res) => {
  const orderType = String(req.body.orderType || '');
  assert(['package', 'hotel', 'ticket'].includes(orderType), 400, '订单类型不正确', 'BAD_TYPE');

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  assert(rawItems.length, 400, '订单里没有选择任何项目', 'EMPTY_ITEMS');

  const items = rawItems.slice(0, 20).map((i) => {
    const unitPrice = Math.max(0, Number(i.unitPrice) || 0);
    const quantity = Math.max(1, Math.min(20, Number(i.quantity) || 1));
    return {
      itemType: String(i.itemType || 'package').slice(0, 20),
      itemName: String(i.itemName || '旅行项目').slice(0, 120),
      unitPrice,
      quantity,
      subtotal: Number((unitPrice * quantity).toFixed(2))
    };
  });
  const amount = Number(items.reduce((sum, i) => sum + i.subtotal, 0).toFixed(2));
  assert(amount >= 0, 400, '金额不正确', 'BAD_AMOUNT');

  const title = String(req.body.title || items[0].itemName).slice(0, 160);
  const destinationId = req.body.destinationId ? Number(req.body.destinationId) : null;
  const orderNo = makeOrderNo();

  const orderId = await db.withTransaction(async (conn) => {
    const [head] = await conn.execute(
      `INSERT INTO orders (order_no, user_id, order_type, destination_id, title, check_in, check_out, guests, amount, status, contact_name, contact_phone, remark)
       VALUES (?,?,?,?,?,?,?,?,?,'pending',?,?,?)`,
      [
        orderNo, req.user.id, orderType, destinationId, title,
        req.body.checkIn || null, req.body.checkOut || null,
        Math.max(1, Math.min(20, Number(req.body.guests) || 1)), amount,
        String(req.body.contactName || '').slice(0, 60) || null,
        String(req.body.contactPhone || '').slice(0, 20) || null,
        String(req.body.remark || '').slice(0, 255) || null
      ]
    );
    for (const i of items) {
      await conn.execute(
        'INSERT INTO order_items (order_id, item_type, item_name, unit_price, quantity, subtotal) VALUES (?,?,?,?,?,?)',
        [head.insertId, i.itemType, i.itemName, i.unitPrice, i.quantity, i.subtotal]
      );
    }
    return head.insertId;
  });

  const order = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [orderId]);
  const savedItems = await db.query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
  ok(res, { ...order, items: savedItems }, '订单已创建，待支付');
}));

/** POST /api/orders/:id/pay  模拟支付 */
router.post('/orders/:id/pay', requireAuth, wrap(async (req, res) => {
  const payMethod = String(req.body.payMethod || 'mock-alipay');
  assert(PAY_METHODS.has(payMethod), 400, '支付方式不正确', 'BAD_PAY_METHOD');

  const order = await db.queryOne('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
  assert(order, 404, '订单不存在', 'NOT_FOUND');
  assert(order.user_id === req.user.id, 403, '无权操作该订单', 'FORBIDDEN');
  assert(order.status === 'pending', 409, '该订单当前状态不能支付', 'BAD_STATUS');

  await db.query(
    "UPDATE orders SET status = 'paid', pay_method = ?, paid_at = NOW() WHERE id = ?",
    [payMethod, order.id]
  );
  const updated = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [order.id]);
  ok(res, {
    ...updated,
    mock: true,
    note: '当前为演示环境，支付为模拟流程，未发生任何真实资金往来。'
  }, '支付成功（模拟）');
}));

/** POST /api/orders/:id/cancel */
router.post('/orders/:id/cancel', requireAuth, wrap(async (req, res) => {
  const order = await db.queryOne('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
  assert(order, 404, '订单不存在', 'NOT_FOUND');
  assert(order.user_id === req.user.id, 403, '无权操作该订单', 'FORBIDDEN');
  assert(['pending', 'paid'].includes(order.status), 409, '该订单当前状态不能取消', 'BAD_STATUS');

  const next = order.status === 'paid' ? 'refunded' : 'cancelled';
  await db.query('UPDATE orders SET status = ? WHERE id = ?', [next, order.id]);
  const updated = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [order.id]);
  ok(res, { ...updated, mock: true }, next === 'refunded' ? '已取消并模拟退款' : '订单已取消');
}));

module.exports = router;
