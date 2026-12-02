const Cart = require('../models/Cart');
const Category = require('../models/Category');
const { formatVND, formatDate, ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, ROLE_LABEL } = require('../utils/format');
const { serverName } = require('../config/env');

// Biến dùng chung cho mọi view
async function setLocals(req, res, next) {
  res.locals.currentUser = req.user;
  res.locals.currentPath = req.path;
  res.locals.query = req.query;
  res.locals.serverName = serverName;
  // Chỉ đọc flash khi session đã có flash: gọi req.flash() trên session trống sẽ tạo
  // session.flash = {} và khiến express-session ghi 1 session rác vào MongoDB cho mỗi request
  const hasFlash = req.session && req.session.flash && Object.keys(req.session.flash).length > 0;
  res.locals.success = hasFlash ? req.flash('success') : [];
  res.locals.error = hasFlash ? req.flash('error') : [];
  res.locals.formatVND = formatVND;
  res.locals.formatDate = formatDate;
  res.locals.ORDER_STATUS = ORDER_STATUS;
  res.locals.PAYMENT_METHOD = PAYMENT_METHOD;
  res.locals.PAYMENT_STATUS = PAYMENT_STATUS;
  res.locals.ROLE_LABEL = ROLE_LABEL;
  res.locals.title = 'T7shop';

  res.locals.cartCount = 0;
  if (req.user && req.user.role === 'buyer') {
    const cart = await Cart.findOne({ user: req.user._id }).lean();
    res.locals.cartCount = cart ? cart.items.reduce((s, i) => s + i.quantity, 0) : 0;
  }
  res.locals.navCategories = await Category.find().sort('name').lean();
  next();
}

module.exports = { setLocals };
