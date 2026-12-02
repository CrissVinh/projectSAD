const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { uploadDir } = require('../config/env');
const { backTo } = require('../utils/format');

fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + ALLOWED[file.mimetype]),
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED[file.mimetype]) return cb(null, true);
    const err = new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname);
    err.message = 'Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.';
    cb(err);
  },
});

// Bọc multer để lỗi upload được báo bằng flash thay vì trang lỗi 500
function productImages(req, res, next) {
  upload.array('images', 5)(req, res, (err) => {
    if (!err) return next();
    const messages = {
      LIMIT_FILE_SIZE: 'Mỗi ảnh tối đa 5MB.',
      LIMIT_FILE_COUNT: 'Tối đa 5 ảnh cho một sản phẩm.',
    };
    req.flash('error', messages[err.code] || err.message || 'Upload ảnh thất bại.');
    res.redirect(backTo(req, '/seller/products'));
  });
}

function removeFiles(filenames = []) {
  for (const name of filenames) {
    fs.promises.unlink(path.join(uploadDir, path.basename(name))).catch(() => {});
  }
}

module.exports = { productImages, removeFiles };
