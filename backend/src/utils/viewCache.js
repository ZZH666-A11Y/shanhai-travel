'use strict';

/**
 * 轻量防刷：同一访客对同一资源每天只计一次。
 * 进程内 Map，重启即清空；对课程原型足够，生产可换 Redis 或数据库唯一键。
 */
const cache = new Map();

function todayKey() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** 返回 true 表示今天第一次访问；false 表示已计过数 */
function firstVisit(key) {
  if (!key) return false;
  const today = todayKey();
  const composite = `${key}|${today}`;
  if (cache.get(composite)) return false;
  cache.set(composite, true);
  if (cache.size > 5000) {
    for (const existing of cache.keys()) {
      if (!existing.endsWith(today)) cache.delete(existing);
    }
  }
  return true;
}

module.exports = { firstVisit };
