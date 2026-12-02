const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { backTo } = require('../utils/format');

const back = (req, fallback = '/cart') => backTo(req, fallback);

exports.show = async (req, res) => {
  const cart = await Cart.getOrCreate(req.user._id);
  await cart.populate({ path: 'items.product', populate: { path: 'shop', select: 'name' } });

  // Bỏ các sản phẩm đã bị xóa; đánh dấu các sản phẩm không còn mua được
  const removed = cart.items.filter((i) => !i.product);
  if (removed.length) {
    cart.items = cart.items.filter((i) => i.product);
    await cart.save();
  }

  const groups = groupByShop(cart.items);
  const total = cart.items.reduce((s, i) => s + (i.product.isAvailable ? i.product.price * i.quantity : 0), 0);
  const hasProblem = cart.items.some((i) => !i.product.isAvailable || i.quantity > i.product.stock);
  res.render('shop/cart', { title: 'Giỏ hàng', groups, total, hasProblem, itemCount: cart.items.length });
};

exports.add = async (req, res) => {
  const quantity = Math.max(1, parseInt(req.body.quantity, 10) || 1);
  const product = await Product.findById(req.body.productId).catch(() => null);
  if (!product || !product.isAvailable) {
    req.flash('error', 'Sản phẩm không tồn tại hoặc đã hết hàng.');
    return res.redirect(back(req, '/products'));
  }

  const cart = await Cart.getOrCreate(req.user._id);
  const newQty = cart.quantityOf(product._id) + quantity;
  if (newQty > product.stock) {
    req.flash('error', `Chỉ còn ${product.stock} sản phẩm "${product.name}" trong kho.`);
    return res.redirect(back(req));
  }
  cart.setQuantity(product._id, newQty);
  await cart.save();

  if (req.body.buyNow) return res.redirect('/checkout');
  req.flash('success', `Đã thêm "${product.name}" vào giỏ hàng.`);
  res.redirect(back(req));
};

exports.update = async (req, res) => {
  const quantity = parseInt(req.body.quantity, 10);
  const cart = await Cart.getOrCreate(req.user._id);
  const product = await Product.findById(req.body.productId).catch(() => null);
  if (!product || Number.isNaN(quantity)) {
    req.flash('error', 'Yêu cầu không hợp lệ.');
    return res.redirect('/cart');
  }
  if (quantity > product.stock) {
    req.flash('error', `Chỉ còn ${product.stock} sản phẩm "${product.name}" trong kho.`);
    return res.redirect('/cart');
  }
  cart.setQuantity(product._id, quantity);
  await cart.save();
  res.redirect('/cart');
};

exports.remove = async (req, res) => {
  const cart = await Cart.getOrCreate(req.user._id);
  cart.setQuantity(req.body.productId, 0);
  await cart.save();
  req.flash('success', 'Đã xóa sản phẩm khỏi giỏ hàng.');
  res.redirect('/cart');
};

function groupByShop(items) {
  const map = new Map();
  for (const item of items) {
    const shop = item.product.shop;
    const key = String(shop._id);
    if (!map.has(key)) map.set(key, { shop, items: [], subtotal: 0 });
    const g = map.get(key);
    g.items.push(item);
    if (item.product.isAvailable) g.subtotal += item.product.price * item.quantity;
  }
  return [...map.values()];
}

exports.groupByShop = groupByShop;
