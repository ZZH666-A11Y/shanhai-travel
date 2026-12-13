'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const config = require('./config');
const db = require('./db');
const { ApiError, fail } = require('./utils/http');
const { firstVisit } = require('./utils/viewCache');

const app = express();

// 只有本机反向代理可信；避免客户端伪造 X-Forwarded-For 影响访客统计
app.set('trust proxy', 'loopback');
app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); next(); });
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

/* ------------------------------------------------------------------ */
/*  接口                                                               */
/* ------------------------------------------------------------------ */

app.get('/api/health', async (_req, res) => {
  try {
    await db.ping();
    res.json({ ok: true, message: 'ok', data: { db: 'up', time: new Date().toISOString() } });
  } catch (err) {
    console.error('[health] 数据库不可用：', err.code || err.message);
    res.status(503).json({ ok: false, message: '数据库暂时不可用', code: 'DB_DOWN' });
  }
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/me', require('./routes/user'));
app.use('/api', require('./routes/upload'));
app.use('/api', require('./routes/catalog'));
app.use('/api', require('./routes/social'));
app.use('/api', require('./routes/booking'));
app.use('/api/admin', require('./routes/admin').admin);
app.use('/api/insights', require('./routes/admin').insights);

/* ------------------------------------------------------------------ */
/*  静态前端                                                           */
/* ------------------------------------------------------------------ */

app.use('/uploads', express.static(config.uploadDir, { maxAge: '7d' }));

/** 记录页面访问（只记 html 页面，供数据看板使用；失败不影响访问） */
function logPageView(req) {
  const accept = String(req.headers.accept || '');
  if (!accept.includes('text/html')) return;
  const raw = decodeURIComponent(req.path);
  const page = raw === '/' ? '/home.html' : (path.extname(raw) ? raw : `${raw}.html`);
  // 同一访客同一页面每天只记一次，避免刷新把访问量刷高
  const visitor = req.user ? `u:${req.user.id}` : `ip:${req.ip || 'unknown'}`;
  if (!firstVisit(`page:${visitor}:${page}`)) return;
  db.query('INSERT INTO page_views (path, user_id) VALUES (?, ?)', [page.slice(0, 120), req.user ? req.user.id : null])
    .catch(() => {});
}

/** 去掉 .html 后缀的友好链接：/destinations -> destinations.html */
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();

  const file = path.resolve(config.frontendDir, '.' + decodeURIComponent(req.path));
  // 防止 ../ 穿越到 frontend 目录之外读取任意 .html（缺陷 X4）
  if (file !== config.frontendDir && !file.startsWith(config.frontendDir + path.sep)) return next();
  if (path.extname(req.path)) return next();

  const candidate = `${file}.html`;
  if (fs.existsSync(candidate)) {
    logPageView(req);
    return res.sendFile(candidate);
  }
  if (req.path === '/' || req.path === '') {
    logPageView(req);
    return res.sendFile(path.join(config.frontendDir, 'home.html'));
  }
  next();
});

app.use(express.static(config.frontendDir, {
  extensions: ['html'],
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  }
}));

/* ------------------------------------------------------------------ */
/*  兜底与错误处理                                                     */
/* ------------------------------------------------------------------ */

app.use('/api', (_req, res) => fail(res, 404, '接口不存在', 'API_NOT_FOUND'));

app.use((req, res) => {
  if (String(req.headers.accept || '').includes('text/html')) {
    return res.status(404).sendFile(path.join(config.frontendDir, 'home.html'));
  }
  fail(res, 404, '页面不存在', 'NOT_FOUND');
});

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof ApiError) return fail(res, err.status, err.message, err.code);
  if (err && err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? '单张图片不能超过 5MB' : '上传失败，请检查文件数量与格式';
    return fail(res, 400, msg, err.code);
  }
  if (err && err.code === 'ER_DUP_ENTRY') return fail(res, 409, '数据已存在，请勿重复提交', 'DUPLICATE');
  console.error('[server error]', err);
  return fail(res, 500, '服务器开小差了，请稍后再试', 'INTERNAL_ERROR');
});

/* ------------------------------------------------------------------ */
/*  启动                                                               */
/* ------------------------------------------------------------------ */

async function start() {
  try {
    await db.ping();
    console.log(`[db] connected -> ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
  } catch (err) {
    console.error('[db] 连接失败：', err.message);
    console.error('     请确认 MySQL 服务已启动，且 backend/.env 中的账号密码正确。');
  }

  /* 启动时自校准老库结构（AUTO_SCHEMA=0 可关闭）：线上 Ver4.0 老库升级到 Ver5.1 靠它补齐缺列 */
  if (process.env.AUTO_SCHEMA !== '0') {
    try {
      const { syncSchema } = require('./db/schema-sync');
      const conn = await db.pool.getConnection();
      try {
        const done = await syncSchema(conn, (msg) => console.log(`[schema] ${msg}`));
        if (done.length) console.log(`[schema] 已补齐 ${done.length} 项`);
      } finally {
        conn.release();
      }
    } catch (err) {
      console.error('[schema] 自校准失败（不影响启动，可手动跑 scripts/migrate-db.js）：', err.code || err.message);
    }
  }

  const server = app.listen(config.port, config.host, () => {
    console.log('');
    console.log('  ShanHai-Travel Ver5.1 已启动');
    console.log(`  本机访问：http://localhost:${config.port}/`);
    console.log(`  局域网访问：http://<本机IP>:${config.port}/`);
    console.log('  按 Ctrl+C 停止服务');
    console.log('');
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[fatal] 端口 ${config.port} 已被占用，请关闭占用进程或修改 backend/.env 中的 PORT。`);
      process.exit(1);
    }
    throw err;
  });
}

if (require.main === module) start();

module.exports = app;
