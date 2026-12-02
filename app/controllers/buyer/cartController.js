// CONTROLLER — Giỏ hàng
const Cart = require('../../models/Cart');
const { BusinessError } = require('../../core/utils/errors');
const { backTo } = require('../../core/utils/format');

exports.show = async (req, res) => {
  const cart = await Cart.loadForUser(req.user._id);
  res.render('buyer/cart', { title: 'Giỏ hàng', groups: cart.groupByShop(), ...cart.summary() });
};

exports.add = async (req, res) => {
  const quantity = Math.max(1, parseInt(req.body.quantity, 10) || 1);
  try {
    const product = await Cart.addProduct(req.user._id, req.body.productId, quantity);
    if (req.body.buyNow) return res.redirect('/checkout');
    req.flash('success', `Đã thêm "${product.name}" vào giỏ hàng.`);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(backTo(req, '/cart'));
};

exports.update = async (req, res) => {
  try {
    await Cart.updateQuantity(req.user._id, req.body.productId, parseInt(req.body.quantity, 10));
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/cart');
};

exports.remove = async (req, res) => {
  await Cart.removeProduct(req.user._id, req.body.productId);
  req.flash('success', 'Đã xóa sản phẩm khỏi giỏ hàng.');
  res.redirect('/cart');
};
