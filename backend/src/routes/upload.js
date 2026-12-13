'use strict';
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');
const { ok, wrap, ApiError } = require('../utils/http');

const router = express.Router();

fs.mkdirSync(config.uploadDir, { recursive: true });

const mime = new Map([
  ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'],
  ['.gif', 'image/gif'], ['.webp', 'image/webp']
]);

function matchesSignature(buffer, type) {
  if (type === 'image/jpeg') return buffer.subarray(0, 3).toString('hex') === 'ffd8ff';
  if (type === 'image/png') return buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  if (type === 'image/gif') return ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6));
  return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 9, fields: 0, parts: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (mime.get(ext) !== file.mimetype) return cb(new ApiError(400, '图片格式不匹配', 'BAD_FILE_TYPE'));
    cb(null, true);
  }
});

let active = 0;
const recent = new Map();
function limitUploads(req, res, next) {
  const now = Date.now();
  for (const [id, entry] of recent) if (entry.until <= now) recent.delete(id);
  const entry = recent.get(req.user.id) || { count: 0, until: now + 60000 };
  if (active >= 2 || entry.count >= 10) return next(new ApiError(429, '请稍后再上传', 'UPLOAD_BUSY'));
  entry.count++;
  recent.set(req.user.id, entry);
  active++;
  res.once('close', () => { active--; });
  next();
}

router.post('/upload', requireAuth, limitUploads, upload.array('files', 9), wrap(async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw new ApiError(400, '没有收到文件', 'NO_FILE');
  if (files.some(f => !matchesSignature(f.buffer, f.mimetype))) throw new ApiError(400, '图片内容与格式不符', 'BAD_FILE_TYPE');
  const saved = [];
  try {
    for (const file of files) {
      const name = crypto.randomUUID() + path.extname(file.originalname).toLowerCase();
      const target = path.join(config.uploadDir, name);
      const handle = await fs.promises.open(target, 'wx');
      saved.push({ name: file.originalname, size: file.size, url: '/uploads/' + name, target });
      try { await handle.writeFile(file.buffer); } finally { await handle.close(); }
    }
  } catch (err) {
    await Promise.allSettled(saved.map(f => fs.promises.unlink(f.target)));
    throw err;
  }
  ok(res, { urls: saved.map(f => f.url), files: saved.map(({ target, ...file }) => file) }, '上传成功');
}));

module.exports = router;
