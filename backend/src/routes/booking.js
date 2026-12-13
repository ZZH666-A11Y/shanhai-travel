'use strict';
/**
 * 预订与订单。
 *
 * 重要：这里的“支付”全部是**模拟流程** —— 只把 orders.status 从 pending 改成 paid
 * 并记录 paid_at / pay_method，不会调用任何真实支付网关，也不会产生任何实际扣款。
 *
 * 2026-12 修复（对应统一缺陷清单）：
 *  - X1 / U34：金额、库存、出行人信息全部由服务端校验，前端传价格不再被信任
 *  - X3：支付改为带状态条件的原子更新，重复点击不会二次支付
 *  - U32：保险等“人/天”附加服务由服务端按 人数 × 晚数 计算
 *  - U33：房型库存按 hotel_rooms.stock 扣减，不同房型各自独立
 *  - U50：取消 / 退款时把房型库存加回去
 */
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { ok, wrap, assert, ApiError } = require('../utils/http');

const router = express.Router();

const PAY_METHODS = new Set(['mock-alipay', 'mock-wechat', 'mock-card', 'mock-balance']);
const MAX_NIGHTS = 30;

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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function dateOnly(value) {
  const text = String(value || '').slice(0, 10);
  if (!DATE_RE.test(text)) return null;
  const d = new Date(`${text}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : text;
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysBetween(from, to) {
  return Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000);
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function cityOf(name) {
  return String(name || '').split('·')[0].trim();
}

/** 出行人信息校验：拒绝“啊啊啊 / 全 1 / 11@gggg”这类乱填（U34） */
function normalizeContact(body) {
  const name = String(body.contactName || '').trim();
  const phone = String(body.contactPhone || '').trim();
  const email = String(body.contactEmail || '').trim();
  const idNo = String(body.contactId || '').trim();

  assert(name.length >= 2 && name.length <= 30, 400, '请填写真实姓名（2-30 个字）', 'BAD_CONTACT_NAME');
  assert(!/^(.)\1+$/.test(name) && /[\u4e00-\u9fa5A-Za-z]/.test(name), 400, '姓名看起来不像是真实姓名', 'BAD_CONTACT_NAME');
  assert(/^1[3-9]\d{9}$/.test(phone), 400, '请填写 11 位大陆手机号', 'BAD_CONTACT_PHONE');
  if (email) assert(/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email), 400, '邮箱格式不正确', 'BAD_CONTACT_EMAIL');
  if (idNo) assert(/^\d{17}[\dXx]$/.test(idNo), 400, '证件号需为 18 位', 'BAD_CONTACT_ID');
  return { name, phone, email, idNo };
}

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

/**
 * POST /api/orders  创建订单（待支付）
 *
 * 请求体：
 *   orderType   package | hotel | ticket
 *   destinationId
 *   checkIn / checkOut / guests / rooms
 *   items: [{ itemType, itemId, quantity }]   ← 不再接收 unitPrice / itemName
 *   contactName / contactPhone / contactEmail / contactId
 */
router.post('/orders', requireAuth, wrap(async (req, res) => {
  const orderType = String(req.body.orderType || '');
  assert(['package', 'hotel', 'ticket'].includes(orderType), 400, '订单类型不正确', 'BAD_TYPE');

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  assert(rawItems.length, 400, '订单里没有选择任何项目', 'EMPTY_ITEMS');
  assert(rawItems.length <= 20, 400, '订单项目过多', 'TOO_MANY_ITEMS');

  const guests = clampInt(req.body.guests, 1, 20, 1);
  const rooms = clampInt(req.body.rooms, 1, 9, 1);
  const checkIn = dateOnly(req.body.checkIn);
  const checkOut = dateOnly(req.body.checkOut);
  const contact = normalizeContact(req.body);

  let nights = 0;
  if (checkIn && checkOut) {
    nights = daysBetween(checkIn, checkOut);
    assert(nights > 0, 400, '退房日期需晚于入住日期', 'BAD_DATES');
    assert(nights <= MAX_NIGHTS, 400, `连住不能超过 ${MAX_NIGHTS} 晚`, 'TOO_LONG');
    assert(checkIn >= today(), 400, '入住日期不能早于今天', 'PAST_DATE');
  }

  let destinationId = req.body.destinationId ? Number(req.body.destinationId) : null;
  let destination = null;
  if (destinationId) {
    destination = await db.queryOne('SELECT id, name FROM destinations WHERE id = ?', [destinationId]);
    assert(destination, 404, '目的地不存在', 'NOT_FOUND');
  }

  const normalized = [];
  let amount = 0;
  let title = '';

  const push = (row) => {
    normalized.push(row);
    amount += row.subtotal;
    title = title || row.itemName;
  };

  for (const raw of rawItems) {
    const itemType = String(raw.itemType || '');
    const itemId = Number(raw.itemId);
    assert(itemId > 0, 400, '订单项目缺少编号，请刷新页面后重试', 'BAD_ITEM_ID');

    if (itemType === 'package') {
      const pkg = await db.queryOne('SELECT * FROM packages WHERE id = ?', [itemId]);
      assert(pkg, 404, '所选套餐不存在', 'NOT_FOUND');
      if (destinationId) assert(pkg.destination_id === destinationId, 400, '套餐与目的地不匹配', 'DEST_MISMATCH');
      destinationId = pkg.destination_id;
      const quantity = guests;
      push({
        itemType: 'package', itemId: pkg.id, itemName: pkg.title,
        unitPrice: Number(pkg.price), quantity, subtotal: Number((Number(pkg.price) * quantity).toFixed(2))
      });
    } else if (itemType === 'room') {
      const room = await db.queryOne(
        `SELECT r.*, h.city, h.name AS hotel_name FROM hotel_rooms r
         JOIN hotels h ON h.id = r.hotel_id WHERE r.id = ?`,
        [itemId]
      );
      assert(room, 404, '所选房型不存在', 'NOT_FOUND');
      let city = room.city;
      if (!city && destination) city = cityOf(destination.name);
      assert(nights > 0, 400, '选择房型需要先选入住与退房日期', 'NO_DATES');
      // 升级差价 = 该房型价格 − 同城最便宜房型，再乘 晚数 × 房间数
      const baseRow = await db.queryOne(
        `SELECT MIN(r.price) AS base FROM hotel_rooms r JOIN hotels h ON h.id = r.hotel_id WHERE h.city = ?`,
        [city]
      );
      const base = Number(baseRow && baseRow.base) || Number(room.price);
      // 套餐订单里房型只补差价；单独订房则按房型全价计费
      const unitPrice = orderType === 'hotel' ? Number(room.price) : Math.max(0, Number(room.price) - base);
      const quantity = nights * rooms;
      const label = orderType === 'hotel'
        ? `${room.name}（${nights} 晚 × ${rooms} 间）`
        : `${room.name} 升级（${nights} 晚 × ${rooms} 间）`;
      push({
        itemType: 'room', itemId: room.id, itemName: label,
        unitPrice, quantity, subtotal: Number((unitPrice * quantity).toFixed(2))
      });
    } else if (itemType === 'ticket') {
      const ticket = await db.queryOne('SELECT * FROM tickets WHERE id = ? AND status = ?', [itemId, 'online']);
      assert(ticket, 404, '所选门票不存在或已下架', 'NOT_FOUND');
      const quantity = clampInt(raw.quantity, 1, 20, guests);
      assert(Number(ticket.stock) >= quantity, 409, `「${ticket.name}」余票不足`, 'OUT_OF_STOCK');
      push({
        itemType: 'ticket', itemId: ticket.id, itemName: ticket.name,
        unitPrice: Number(ticket.price), quantity, subtotal: Number((Number(ticket.price) * quantity).toFixed(2))
      });
    } else if (itemType === 'addon') {
      const addon = await db.queryOne('SELECT * FROM addons WHERE id = ? AND status = ?', [itemId, 'online']);
      assert(addon, 404, '所选附加服务不存在', 'NOT_FOUND');
      const unit = String(addon.unit || '');
      let quantity;
      if (unit.includes('人/天') || unit.includes('人／天')) quantity = guests * Math.max(1, nights);
      else if (unit === '人') quantity = guests;
      else quantity = clampInt(raw.quantity, 1, 10, 1);
      push({
        itemType: 'addon', itemId: addon.id, itemName: addon.name,
        unitPrice: Number(addon.price), quantity, subtotal: Number((Number(addon.price) * quantity).toFixed(2))
      });
    } else {
      throw new ApiError(400, `不支持的订单项目类型：${itemType || '空'}`, 'BAD_ITEM_TYPE');
    }
  }

  // 早鸟优惠也由服务端计算，前端不能自己加负数项目
  let discount = 0;
  if (checkIn && nights) {
    const daysAhead = daysBetween(today(), checkIn);
    if (daysAhead >= 14) discount = 200;
  }
  if (discount > 0) {
    normalized.push({
      itemType: 'discount', itemId: null, itemName: '早鸟优惠（提前 14 天以上）',
      unitPrice: -discount, quantity: 1, subtotal: -discount
    });
    amount -= discount;
  }

  amount = Number(Math.max(0, amount).toFixed(2));
  assert(amount >= 0, 400, '金额不正确', 'BAD_AMOUNT');
  assert(title, 400, '订单标题为空', 'EMPTY_TITLE');

  const orderNo = makeOrderNo();

  // 防连点：同一用户 10 秒内提交完全相同的订单，直接返回上一单，避免重复下单（X3 同族问题）
  const dup = await db.queryOne(
    `SELECT id FROM orders
     WHERE user_id = ? AND status = 'pending' AND order_type = ? AND amount = ?
       AND (check_in <=> ?) AND (check_out <=> ?) AND title = ?
       AND created_at >= DATE_SUB(NOW(), INTERVAL 10 SECOND)
     ORDER BY id DESC LIMIT 1`,
    [req.user.id, orderType, amount, checkIn, checkOut, String(title).slice(0, 160)]
  );
  if (dup) {
    const existed = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [dup.id]);
    const existedItems = await db.query('SELECT * FROM order_items WHERE order_id = ?', [dup.id]);
    return ok(res, { ...existed, items: existedItems }, '订单已提交，未重复创建');
  }

  const orderId = await db.withTransaction(async (conn) => {
    const [head] = await conn.execute(
      `INSERT INTO orders (order_no, user_id, order_type, destination_id, title, check_in, check_out, guests, amount, status, contact_name, contact_phone, remark)
       VALUES (?,?,?,?,?,?,?,?,?,'pending',?,?,?)`,
      [
        orderNo, req.user.id, orderType, destinationId, String(title).slice(0, 160),
        checkIn, checkOut, guests, amount, contact.name, contact.phone,
        [contact.email, contact.idNo, String(req.body.remark || '').slice(0, 120)].filter(Boolean).join(' / ').slice(0, 255) || null
      ]
    );

    for (const item of normalized) {
      await conn.execute(
        'INSERT INTO order_items (order_id, item_type, item_id, item_name, unit_price, quantity, subtotal) VALUES (?,?,?,?,?,?,?)',
        [head.insertId, item.itemType, item.itemId, item.itemName, item.unitPrice, item.quantity, item.subtotal]
      );
      // 房型库存：条件更新，卖完就回滚整单（U33）
      if (item.itemType === 'room' && item.itemId) {
        const [stockResult] = await conn.execute(
          'UPDATE hotel_rooms SET stock = stock - ? WHERE id = ? AND stock >= ?',
          [item.quantity, item.itemId, item.quantity]
        );
        if (!stockResult.affectedRows) {
          throw new ApiError(409, '所选房型库存不足，请换一个房型或日期', 'OUT_OF_STOCK');
        }
      }
      if (item.itemType === 'ticket' && item.itemId) {
        const [ticketResult] = await conn.execute(
          'UPDATE tickets SET stock = stock - ? WHERE id = ? AND stock >= ?',
          [item.quantity, item.itemId, item.quantity]
        );
        if (!ticketResult.affectedRows) {
          throw new ApiError(409, '门票余票不足，请减少数量', 'OUT_OF_STOCK');
        }
      }
    }
    return head.insertId;
  });

  const order = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [orderId]);
  const savedItems = await db.query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
  ok(res, { ...order, items: savedItems }, '订单已创建，待支付');
}));

/** POST /api/orders/:id/pay  模拟支付（幂等，X3） */
router.post('/orders/:id/pay', requireAuth, wrap(async (req, res) => {
  const payMethod = String(req.body.payMethod || 'mock-alipay');
  assert(PAY_METHODS.has(payMethod), 400, '支付方式不正确', 'BAD_PAY_METHOD');

  const order = await db.queryOne('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
  assert(order, 404, '订单不存在', 'NOT_FOUND');
  assert(order.user_id === req.user.id, 403, '无权操作该订单', 'FORBIDDEN');

  if (order.status === 'paid') {
    const paid = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [order.id]);
    return ok(res, {
      ...paid, mock: true,
      note: '该订单已支付，未重复扣款。当前为演示环境，未发生任何真实资金往来。'
    }, '订单已是已支付状态');
  }
  assert(order.status === 'pending', 409, '该订单当前状态不能支付', 'BAD_STATUS');

  // 带 status 条件：并发请求只有一个能把 pending 改为 paid
  const result = await db.query(
    "UPDATE orders SET status = 'paid', pay_method = ?, paid_at = NOW() WHERE id = ? AND status = 'pending'",
    [payMethod, order.id]
  );
  assert(result.affectedRows === 1, 409, '订单状态已变化，请刷新后重试', 'CONFLICT');

  const updated = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [order.id]);
  ok(res, {
    ...updated,
    mock: true,
    note: '当前为演示环境，支付为模拟流程，未发生任何真实资金往来。'
  }, '支付成功（模拟）');
}));

/** POST /api/orders/:id/cancel  取消 / 退款，并回滚房型与门票库存（U50） */
router.post('/orders/:id/cancel', requireAuth, wrap(async (req, res) => {
  const order = await db.queryOne('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
  assert(order, 404, '订单不存在', 'NOT_FOUND');
  assert(order.user_id === req.user.id, 403, '无权操作该订单', 'FORBIDDEN');
  assert(['pending', 'paid'].includes(order.status), 409, '该订单当前状态不能取消', 'BAD_STATUS');

  const next = order.status === 'paid' ? 'refunded' : 'cancelled';
  const items = await db.query(
    "SELECT item_type, item_id, quantity FROM order_items WHERE order_id = ? AND item_type IN ('room','ticket')",
    [order.id]
  );

  await db.withTransaction(async (conn) => {
    const [result] = await conn.execute(
      'UPDATE orders SET status = ? WHERE id = ? AND status = ?',
      [next, order.id, order.status]
    );
    if (!result.affectedRows) throw new ApiError(409, '订单状态已变化，请刷新后重试', 'CONFLICT');

    for (const item of items) {
      if (!item.item_id) continue;
      const table = item.item_type === 'room' ? 'hotel_rooms' : 'tickets';
      await conn.execute(`UPDATE ${table} SET stock = stock + ? WHERE id = ?`, [item.quantity, item.item_id]);
    }
  });

  const updated = await db.queryOne(`${ORDER_SELECT} WHERE o.id = ?`, [order.id]);
  ok(res, { ...updated, mock: true }, next === 'refunded' ? '已取消并模拟退款，库存已恢复' : '订单已取消，库存已恢复');
}));

module.exports = router;