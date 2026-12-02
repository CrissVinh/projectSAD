const mongoose = require('mongoose');
const Product = require('../models/Product');
const { serverName } = require('../config/env');

exports.home = async (req, res) => {
  const [newest, categories] = await Promise.all([
    Product.find({ status: 'active', stock: { $gt: 0 } }).sort('-createdAt').limit(12).populate('shop', 'name'),
    Product.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
      { $unwind: '$cat' },
      { $project: { name: '$cat.name', slug: '$cat.slug', count: 1 } },
      { $sort: { name: 1 } },
    ]),
  ]);
  res.render('shop/home', { title: 'T7shop — Mua sắm trực tuyến', newest, categories });
};

// Dùng cho Nginx/Docker healthcheck và demo cân bằng tải
exports.health = (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.json({
    status: 'ok',
    server: serverName,
    db: states[mongoose.connection.readyState] || 'unknown',
    time: new Date().toISOString(),
  });
};
