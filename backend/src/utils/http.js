'use strict';
/** 统一响应体 + 异步路由包装 + 业务异常 */
class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'ERROR';
  }
}

const ok = (res, data = null, message = 'ok') => res.json({ ok: true, message, data });
const fail = (res, status, message, code) => res.status(status).json({ ok: false, message, code: code || 'ERROR' });

/** 包装 async 路由，异常统一交给 error handler */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const assert = (cond, status, message, code) => {
  if (!cond) throw new ApiError(status, message, code);
};

module.exports = { ApiError, ok, fail, wrap, assert };
