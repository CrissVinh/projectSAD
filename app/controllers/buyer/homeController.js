// CONTROLLER — Trang chủ & healthcheck
const mongoose = require('mongoose');
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const { serverName } = require('../../core/config/env');

exports.home = async (req, res) => {
  const [newest, categories] = await Promise.all([
    Product.find({ status: 'active', stock: { $gt: 0 } }).sort('-createdAt').limit(12).populate('shop', 'name'),
    Category.listWithActiveProductCount(),
  ]);
  res.render('buyer/home', { title: 'T7shop — Mua sắm trực tuyến', newest, categories });
};

// Dùng cho Docker healthcheck và demo cân bằng tải
exports.health = (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.json({
    status: 'ok',
    server: serverName,
    db: states[mongoose.connection.readyState] || 'unknown',
    time: new Date().toISOString(),
  });
};
