const Shop = require('../models/Shop');

// Nạp shop của chủ shop đang đăng nhập vào req.shop
async function loadMyShop(req, res, next) {
  req.shop = await Shop.findOne({ owner: req.user._id });
  if (!req.shop) {
    req.shop = await Shop.create({ owner: req.user._id, name: `Shop của ${req.user.name}` });
  }
  res.locals.myShop = req.shop;
  next();
}

module.exports = { loadMyShop };
