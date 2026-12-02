const Shop = require('../../models/Shop');

// Nạp shop của chủ shop đang đăng nhập vào req.shop
async function loadMyShop(req, res, next) {
  req.shop = await Shop.getOrCreateForOwner(req.user);
  res.locals.myShop = req.shop;
  next();
}

module.exports = { loadMyShop };
