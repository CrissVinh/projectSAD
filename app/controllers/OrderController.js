// CONTROLLER — Đơn hàng: người mua đặt hàng / theo dõi / hủy, chủ shop xử lý đơn của shop mình
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const { getErrors } = require('../core/middlewares/validate');
const { BusinessError } = require('../core/utils/errors');

const SELLER_LAYOUT = 'layouts/seller';

// ===== Người mua: đặt hàng =====

function renderCheckout(res, cart, user, { errors = [], old } = {}) {
  const groups = cart.groupByShop();
  res.status(errors.length ? 422 : 200).render('orders/checkout', {
    title: 'Thanh toán',
    groups,
    total: groups.reduce((s, g) => s + g.subtotal, 0),
    errors,
    old: old || { fullName: user.name, phone: user.phone, address: user.address, paymentMethod: 'cod' },
  });
}

exports.showCheckout = async (req, res) => {
  const cart = await Cart.loadForUser(req.user._id);
  try {
    cart.assertReadyForCheckout();
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
    return res.redirect('/cart');
  }
  renderCheckout(res, cart, req.user);
};

exports.placeOrder = async (req, res) => {
  const errors = getErrors(req);
  if (errors.length) {
    const cart = await Cart.loadForUser(req.user._id);
    return renderCheckout(res, cart, req.user, { errors, old: req.body });
  }

  let paymentGroup;
  try {
    paymentGroup = await Order.createFromCart(req.user._id, req.body);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
    return res.redirect('/cart');
  }
  await req.user.rememberShippingInfo(req.body);

  if (req.body.paymentMethod === 'vietqr') return res.redirect(`/payment/${paymentGroup}`);
  req.flash('success', 'Đặt hàng thành công! Bạn sẽ thanh toán khi nhận hàng.');
  res.redirect('/orders');
};

// ===== Người mua: đơn hàng của tôi =====

exports.myOrders = async (req, res) => {
  const filter = { buyer: req.user._id };
  if (Order.isValidStatus(req.query.status)) filter.status = req.query.status;
  const orders = await Order.find(filter).sort('-createdAt').populate('shop', 'name');
  res.render('orders/list', { title: 'Đơn hàng của tôi', orders, status: filter.status || '' });
};

exports.myOrderDetail = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.id, buyer: req.user._id }).populate('shop', 'name');
  if (!order) return next();
  res.render('orders/detail', { title: `Đơn hàng ${order.code}`, order });
};

exports.cancelByBuyer = async (req, res) => {
  try {
    await Order.cancelByBuyer(req.params.id, req.user._id);
    req.flash('success', 'Đã hủy đơn hàng.');
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(`/orders/${req.params.id}`);
};

// ===== Chủ shop: đơn hàng của shop mình =====

exports.sellerList = async (req, res) => {
  const filter = { shop: req.shop._id };
  if (Order.isValidStatus(req.query.status)) filter.status = req.query.status;
  const orders = await Order.find(filter).sort('-createdAt').populate('buyer', 'name email');
  res.render('orders/seller-list', { layout: SELLER_LAYOUT, title: 'Đơn hàng của shop', orders, status: filter.status || '' });
};

exports.sellerDetail = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.id, shop: req.shop._id }).populate('buyer', 'name email phone');
  if (!order) return next();
  res.render('orders/seller-detail', {
    layout: SELLER_LAYOUT,
    title: `Đơn hàng ${order.code}`,
    order,
    nextStatuses: order.nextStatuses(),
  });
};

exports.updateStatus = async (req, res) => {
  try {
    await Order.updateStatusBySeller(req.params.id, req.shop._id, req.body.status);
    req.flash('success', 'Đã cập nhật trạng thái đơn hàng.');
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(`/seller/orders/${req.params.id}`);
};
