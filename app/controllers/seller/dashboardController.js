// CONTROLLER — Trang tổng quan của chủ shop
const Product = require('../../models/Product');
const Order = require('../../models/Order');

exports.dashboard = async (req, res) => {
  const shopId = req.shop._id;
  const [productCount, outOfStock, stats] = await Promise.all([
    Product.countDocuments({ shop: shopId }),
    Product.countDocuments({ shop: shopId, stock: 0 }),
    Order.statsForShop(shopId),
  ]);
  res.render('seller/dashboard', { layout: '_layouts/seller', title: 'Kênh người bán', productCount, outOfStock, ...stats });
};
