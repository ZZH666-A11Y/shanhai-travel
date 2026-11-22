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

const ALLOWED = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 9 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED.has(ext)) return cb(new ApiError(400, '只支持 jpg / png / webp / gif 图片', 'BAD_FILE_TYPE'));
    cb(null, true);
  }
});

/** POST /api/upload  （form-data: files[]，最多 9 张，单张 ≤ 5MB） */
router.post('/upload', requireAuth, upload.array('files', 9), wrap(async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw new ApiError(400, '没有收到文件', 'NO_FILE');
  ok(res, {
    urls: files.map((f) => `/uploads/${f.filename}`),
    files: files.map((f) => ({ name: f.originalname, size: f.size, url: `/uploads/${f.filename}` }))
  }, '上传成功');
}));

module.exports = router;
