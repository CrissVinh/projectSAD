const crypto = require('crypto');
const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { getErrors } = require('../middlewares/validate');
const { groupByShop } = require('./cartController');

class CheckoutError extends Error {}

async function loadCart(userId) {
  const cart = await Cart.getOrCreate(userId);
  await cart.populate({ path: 'items.product', populate: { path: 'shop', select: 'name' } });
  cart.items = cart.items.filter((i) => i.product);
  return cart;
}

function renderCheckout(res, cart, user, { errors = [], old } = {}) {
  const groups = groupByShop(cart.items);
  const total = groups.reduce((s, g) => s + g.subtotal, 0);
  res.status(errors.length ? 422 : 200).render('shop/checkout', {
    title: 'Thanh toán',
    groups,
    total,
    errors,
    old: old || { fullName: user.name, phone: user.phone, address: user.address, paymentMethod: 'cod' },
  });
}

exports.showCheckout = async (req, res) => {
  const cart = await loadCart(req.user._id);
  if (!cart.items.length) {
    req.flash('error', 'Giỏ hàng đang trống.');
    return res.redirect('/cart');
  }
  const problem = cart.items.find((i) => !i.product.isAvailable || i.quantity > i.product.stock);
  if (problem) {
    req.flash('error', `Sản phẩm "${problem.product.name}" đã hết hàng hoặc không đủ số lượng. Vui lòng cập nhật giỏ hàng.`);
    return res.redirect('/cart');
  }
  renderCheckout(res, cart, req.user);
};

// Đặt hàng: tách đơn theo shop, trừ tồn kho, xóa giỏ — tất cả trong 1 transaction
exports.placeOrder = async (req, res) => {
  const errors = getErrors(req);
  if (errors.length) {
    const cart = await loadCart(req.user._id);
    return renderCheckout(res, cart, req.user, { errors, old: req.body });
  }

  const { fullName, phone, address, note, paymentMethod } = req.body;
  const paymentGroup = crypto.randomUUID();
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const cart = await Cart.findOne({ user: req.user._id }).session(session);
      if (!cart || !cart.items.length) throw new CheckoutError('Giỏ hàng đang trống.');

      const products = await Product.find({ _id: { $in: cart.items.map((i) => i.product) } }).session(session);
      const byId = new Map(products.map((p) => [String(p._id), p]));
      const orders = new Map(); // shopId -> order data

      for (const item of cart.items) {
        const p = byId.get(String(item.product));
        if (!p || !(await Product.decreaseStock(p._id, item.quantity, session))) {
          throw new CheckoutError(`Sản phẩm "${p ? p.name : 'đã bị xóa'}" không đủ hàng. Vui lòng cập nhật giỏ hàng.`);
        }
        const key = String(p.shop);
        if (!orders.has(key)) {
          orders.set(key, {
            buyer: req.user._id,
            shop: p.shop,
            paymentGroup,
            items: [],
            totalAmount: 0,
            shippingAddress: { fullName, phone, address },
            note,
            paymentMethod,
          });
        }
        const o = orders.get(key);
        o.items.push({ product: p._id, name: p.name, price: p.price, image: p.images[0] || '', quantity: item.quantity });
        o.totalAmount += p.price * item.quantity;
      }

      await Order.create([...orders.values()], { session, ordered: true });
      cart.items = [];
      await cart.save({ session });
    });
  } catch (err) {
    if (!(err instanceof CheckoutError)) throw err;
    req.flash('error', err.message);
    return res.redirect('/cart');
  } finally {
    await session.endSession();
  }

  // Lưu địa chỉ cho lần mua sau
  if (!req.user.address || !req.user.phone) {
    req.user.address = req.user.address || address;
    req.user.phone = req.user.phone || phone;
    await req.user.save();
  }

  if (paymentMethod === 'online_mock') return res.redirect(`/payment/${paymentGroup}`);
  req.flash('success', 'Đặt hàng thành công! Bạn sẽ thanh toán khi nhận hàng.');
  res.redirect('/orders');
};

// ----- Thanh toán online giả lập -----
async function unpaidGroupOrders(req) {
  return Order.find({
    buyer: req.user._id,
    paymentGroup: req.params.groupId,
    paymentMethod: 'online_mock',
    paymentStatus: 'unpaid',
    status: { $ne: 'cancelled' },
  }).populate('shop', 'name');
}

exports.showPayment = async (req, res) => {
  const orders = await unpaidGroupOrders(req);
  if (!orders.length) {
    req.flash('error', 'Không có đơn hàng nào cần thanh toán.');
    return res.redirect('/orders');
  }
  const total = orders.reduce((s, o) => s + o.totalAmount, 0);
  res.render('shop/payment', { title: 'Thanh toán online', orders, total, groupId: req.params.groupId, errors: [], old: {} });
};

exports.pay = async (req, res) => {
  const orders = await unpaidGroupOrders(req);
  if (!orders.length) {
    req.flash('error', 'Không có đơn hàng nào cần thanh toán.');
    return res.redirect('/orders');
  }
  const errors = getErrors(req);
  if (errors.length) {
    const total = orders.reduce((s, o) => s + o.totalAmount, 0);
    return res.status(422).render('shop/payment', {
      title: 'Thanh toán online', orders, total, groupId: req.params.groupId, errors, old: req.body,
    });
  }
  await Order.updateMany({ _id: { $in: orders.map((o) => o._id) } }, { paymentStatus: 'paid' });
  req.flash('success', 'Thanh toán thành công (giả lập). Cảm ơn bạn đã mua sắm tại T7shop!');
  res.redirect('/orders');
};

// ----- Đơn hàng của người mua -----
exports.myOrders = async (req, res) => {
  const filter = { buyer: req.user._id };
  if (Order.NEXT_STATUS[req.query.status]) filter.status = req.query.status;
  const orders = await Order.find(filter).sort('-createdAt').populate('shop', 'name');
  res.render('shop/orders', { title: 'Đơn hàng của tôi', orders, status: req.query.status || '' });
};

exports.orderDetail = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.id, buyer: req.user._id }).populate('shop', 'name');
  if (!order) return next();
  res.render('shop/order-detail', { title: `Đơn hàng ${order.code}`, order });
};

exports.cancel = async (req, res) => {
  const session = await mongoose.startSession();
  let ok = false;
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({ _id: req.params.id, buyer: req.user._id }).session(session);
      ok = !!order && order.status === 'pending' && order.paymentStatus === 'unpaid';
      if (ok) await order.cancel(session);
    });
  } finally {
    await session.endSession();
  }
  req.flash(ok ? 'success' : 'error', ok ? 'Đã hủy đơn hàng.' : 'Chỉ có thể hủy đơn đang chờ xác nhận và chưa thanh toán.');
  res.redirect(`/orders/${req.params.id}`);
};
