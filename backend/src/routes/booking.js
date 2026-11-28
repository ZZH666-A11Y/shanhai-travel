'use strict';
/**
 * 预订与订单。
 *
 * 重要：这里的“支付”全部是**模拟流程** —— 只把 orders.status 从 pending 改成 paid
 * 并记录 paid_at / pay_method，不会调用任何真实支付网关，也不会产生任何实际扣款。
 */
const express = require('express');
const db = require('../db');
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth');
const { ok, wrap, assert } = require('../utils/http');

const router = express.Router();

const PAY_METHODS = new Set(['mock-alipay', 'mock-wechat', 'mock-card', 'mock-balance']);

function makeOrderNo() {
  const d = new Date();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const rand = crypto.randomBytes(7).toString('hex');
  return `SH${stamp}${rand}`;
}

const ORDER_SELECT = `
  SELECT o.id, o.order_no, o.user_id, o.order_type, o.destination_id, o.title,
         o.check_in, o.check_out, o.guests, o.amount, o.status, o.contact_name, o.contact_phone,
         o.remark, o.pay_method, o.refund_amount, o.paid_at, o.created_at, o.updated_at, d.name AS destination_name, d.cover_image AS destination_cover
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

async function priceSelection(conn, selected, { destinationId, city, guests, nights, roomCount, orderType }) {
  const [rooms] = await conn.execute(
    "SELECT r.id, r.name, r.price FROM hotel_rooms r JOIN hotels h ON h.id=r.hotel_id WHERE h.city=? AND h.status='online' ORDER BY r.price, r.id", [city]
  );
  const items = [];
  const seen = new Set();
  const allowed = { package: ['package', 'room', 'ticket', 'addon'], hotel: ['room', 'addon'], ticket: ['ticket'] };
  const records = {
    package: ["SELECT title AS name, price FROM packages WHERE id=? AND destination_id=? AND status='online'", destinationId],
    ticket: ["SELECT name, price FROM tickets WHERE id=? AND destination_id=? AND status='online'", destinationId],
    addon: ["SELECT name, price FROM addons WHERE id=? AND status='online'"]
  };
  for (const entry of selected) {
    assert(entry && allowed[orderType].includes(entry.itemType), 400, '项目类型不正确', 'BAD_ITEM');
    const { itemType, itemId } = entry;
    const key = itemType === 'room' || itemType === 'package' ? itemType : itemType + '-' + itemId;
    assert(Number.isSafeInteger(itemId) && itemId > 0 && !seen.has(key), 400, '项目无效或重复', 'BAD_ITEM');
    seen.add(key);
    let row;
    if (itemType === 'room') {
      row = rooms.find((room) => room.id === itemId);
    } else {
      const [sql, ...scope] = records[itemType];
      [[row]] = await conn.execute(sql, [itemId, ...scope]);
    }
    assert(row, 400, '所选项目不可订', 'BAD_ITEM');
    let unitPrice = Number(row.price);
    const quantity = itemType === 'room' ? nights * roomCount : itemType === 'addon' ? 1 : guests;
    if (itemType === 'room' && orderType === 'package') unitPrice -= Number(rooms[0].price);
    items.push({ itemType, itemName: row.name, unitPrice, quantity, subtotal: Number((quantity * unitPrice).toFixed(2)) });
  }
  const primary = { package: 'package', hotel: 'room', ticket: 'ticket' }[orderType];
  assert(items.some((item) => item.itemType === primary), 400, '缺少预订主项目', 'BAD_ITEM');
  return items;
}

/** POST /api/orders  创建订单（待支付） */
router.post('/orders', requireAuth, wrap(async (req, res) => {
  const orderType = String(req.body.orderType || '');
  assert(['package', 'hotel', 'ticket'].includes(orderType), 400, '订单类型不正确', 'BAD_TYPE');

  const { checkIn, checkOut, contactName, contactPhone } = req.body;
  const destinationId = Number(req.body.destinationId);
  const guests = Number(req.body.guests);
  assert(Number.isSafeInteger(guests) && guests >= 1 && guests <= 20, 400, '人数不正确', 'BAD_GUESTS');
  assert(typeof contactName === 'string' && contactName.trim() && /^1\d{10}$/.test(contactPhone), 400, '请填写联系人与手机号', 'BAD_CONTACT');
  const day = (value) => {
    assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 400, '日期格式不正确', 'BAD_DATE');
    const stamp = Date.parse(value);
    assert(Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(value), 400, '日期无效', 'BAD_DATE');
    return stamp / 86400000;
  };
  const roomCount = req.body.roomCount ?? 1;
  assert([1, 2].includes(roomCount), 400, '房间数量无效', 'BAD_ROOMS');
  const start = day(checkIn);
  const nights = day(checkOut) - start;
  const today = Math.floor((Date.now() + 8 * 3600000) / 86400000);

  const selected = req.body.items;
  assert(Array.isArray(selected) && selected.length && selected.length <= 20, 400, '请检查订单明细', 'EMPTY_ITEMS');
  const requestKey = req.body.requestKey ?? null;
  assert(requestKey === null || (typeof requestKey === 'string' && /^[0-9a-f]{32}$/.test(requestKey)), 400, '订单请求标识无效', 'BAD_REQUEST_KEY');
  const remark = String(req.body.remark || '').slice(0, 255) || null;
  const signature = [orderType, destinationId, checkIn, checkOut, guests, roomCount, contactName, contactPhone, remark,
    selected.map(item => [item?.itemType, item?.itemId])];
  const requestHash = requestKey && crypto.createHash('sha256').update(JSON.stringify(signature)).digest();
  const orderId = await db.withTransaction(async (conn) => {
    if (requestKey) {
      // Serialize keyed checkouts for this account before reading the current order.
      await conn.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [req.user.id]);
      const [[previous]] = await conn.execute('SELECT id, request_hash FROM orders WHERE user_id=? AND request_key=?', [req.user.id, requestKey]);
      if (previous) {
        assert(previous.request_hash.equals(requestHash), 409, '订单内容已变化，请重新确认', 'ORDER_REQUEST_CONFLICT');
        return previous.id;
      }
    }
    assert(start >= today && nights > 0 && nights <= 30, 400, '请检查出行日期（最多 30 晚）', 'BAD_DATE');
    const [[dest]] = await conn.execute("SELECT name, TRIM(SUBSTRING_INDEX(name, '·', 1)) AS city FROM destinations WHERE id=? AND status='online' FOR SHARE", [destinationId]);
    assert(dest, 400, '目的地不可订', 'BAD_DESTINATION');
    const items = await priceSelection(conn, selected, { destinationId, city: dest.city, guests, nights, roomCount, orderType });
    const sum = items.reduce((total, item) => total + Math.round(item.subtotal * 100), 0) / 100;
    const discount = orderType === 'package' && start - today >= 14 ? Math.min(200, sum) : 0;
    if (discount) items.push({ itemType: 'discount', itemName: '早鸟优惠', unitPrice: -discount, quantity: 1, subtotal: -discount });
    const amount = Number((sum - discount).toFixed(2));
    const title = (dest.name + ' ' + items[0].itemName).slice(0, 160);
    const [head] = await conn.execute(
      `INSERT INTO orders (order_no, user_id, order_type, destination_id, title, check_in, check_out, guests, amount, status, contact_name, contact_phone, remark, request_key, request_hash)
       VALUES (?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?)`,
      [
        makeOrderNo(), req.user.id, orderType, destinationId, title,
        checkIn, checkOut, guests, amount,
        String(req.body.contactName || '').slice(0, 60) || null,
        String(req.body.contactPhone || '').slice(0, 20) || null,
        remark, requestKey, requestHash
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
  ok(res, { ...order, items: savedItems }, order.status === 'pending' ? '待支付' : '订单已处理');
}));

/** POST /api/orders/:id/pay  模拟支付 */
router.post('/orders/:id/pay', requireAuth, wrap(async (req, res) => {
  const payMethod = String(req.body.payMethod || 'mock-alipay');
  assert(PAY_METHODS.has(payMethod), 400, '支付方式不正确', 'BAD_PAY_METHOD');

  const order = await db.queryOne('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
  assert(order, 404, '订单不存在', 'NOT_FOUND');
  assert(order.user_id === req.user.id, 403, '无权操作该订单', 'FORBIDDEN');
  assert(order.status === 'pending', 409, '该订单当前状态不能支付', 'BAD_STATUS');

  const changed = await db.query(
    "UPDATE orders SET status = 'paid', pay_method = ?, paid_at = NOW() WHERE id = ? AND status = 'pending'",
    [payMethod, order.id]
  );
  assert(changed.affectedRows === 1, 409, '订单状态已变化，请刷新', 'BAD_STATUS');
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
  const changed = await db.query(
    `UPDATE orders SET status=?, refund_amount=CASE
       WHEN ?='cancelled' THEN NULL
       WHEN DATEDIFF(check_in, DATE(UTC_TIMESTAMP() + INTERVAL 8 HOUR)) >= 3 THEN amount
       WHEN DATEDIFF(check_in, DATE(UTC_TIMESTAMP() + INTERVAL 8 HOUR)) >= 1 THEN ROUND(amount/2, 2)
       ELSE 0 END WHERE id=? AND status=?`, [next, next, order.id, order.status]
  );
  assert(changed.affectedRows === 1, 409, '订单状态已变化，请刷新', 'BAD_STATUS');
  const updated = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [order.id]);
  ok(res, { ...updated, mock: true }, next === 'refunded' ? '已取消并模拟退款' : '订单已取消');
}));

module.exports = router;
