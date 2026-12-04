// CONTROLLER — Đặt hàng, thanh toán MoMo, đơn hàng của người mua
const Cart = require('../../models/Cart');
const Order = require('../../models/Order');
const { getErrors } = require('../../core/middlewares/validate');
const { BusinessError } = require('../../core/utils/errors');

function renderCheckout(res, cart, user, { errors = [], old } = {}) {
  const groups = cart.groupByShop();
  res.status(errors.length ? 422 : 200).render('buyer/checkout', {
    title: 'Thanh toán',
    groups,
    total: groups.reduce((s, g) => s + g.subtotal, 0),
    errors,
    old: old || { fullName: user.name, phone: user.phone, address: user.address, paymentMethod: 'cod' },
  });
}


// ----- Checkout -----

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

  if (req.body.paymentMethod === 'momo') return res.redirect(`/payment/${paymentGroup}`);
  req.flash('success', 'Đặt hàng thành công! Bạn sẽ thanh toán khi nhận hàng.');
  res.redirect('/orders');
};

// ----- Thanh toán MoMo -----

exports.showPayment = async (req, res) => {
  const orders = await Order.findPayableGroup(req.user._id, req.params.groupId);
  if (!orders.length) {
    req.flash('error', 'Không có đơn hàng nào cần thanh toán.');
    return res.redirect('/orders');
  }
  res.render('buyer/payment', {
    title: 'Thanh toán MoMo',
    orders,
    total: orders.reduce((s, o) => s + o.totalAmount, 0),
    groupId: req.params.groupId,
  });
};

// Tạo giao dịch MoMo rồi chuyển người mua sang trang thanh toán của MoMo
exports.pay = async (req, res) => {
  try {
    const payUrl = await Order.startMomoPayment(req.user._id, req.params.groupId);
    return res.redirect(payUrl);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
    res.redirect(`/payment/${encodeURIComponent(req.params.groupId)}`);
  }
};

// MoMo chuyển người mua về đây sau khi thanh toán (hoặc bấm hủy)
exports.momoReturn = async (req, res) => {
  try {
    const { paid, message } = await Order.confirmMomoPayment(req.query.orderId);
    if (paid) req.flash('success', 'Thanh toán MoMo thành công. Cảm ơn bạn đã mua sắm tại T7shop!');
    else req.flash('error', `Chưa thanh toán: ${(message || 'giao dịch chưa hoàn tất').replace(/\.+$/, '')}. Bạn có thể thanh toán lại trong đơn hàng.`);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/orders');
};

// MoMo báo kết quả server-to-server. Luôn trả 204 để MoMo không gửi lại liên tục.
exports.momoIpn = async (req, res) => {
  try {
    await Order.handleMomoIpn(req.body);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    console.warn('[momo-ipn]', err.message);
  }
  res.sendStatus(204);
};

// ----- Đơn hàng của tôi -----

exports.myOrders = async (req, res) => {
  const filter = { buyer: req.user._id };
  if (Order.isValidStatus(req.query.status)) filter.status = req.query.status;
  const orders = await Order.find(filter).sort('-createdAt').populate('shop', 'name');
  res.render('buyer/orders', { title: 'Đơn hàng của tôi', orders, status: filter.status || '' });
};

exports.orderDetail = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.id, buyer: req.user._id }).populate('shop', 'name');
  if (!order) return next();
  res.render('buyer/order-detail', { title: `Đơn hàng ${order.code}`, order });
};

exports.cancel = async (req, res) => {
  try {
    await Order.cancelByBuyer(req.params.id, req.user._id);
    req.flash('success', 'Đã hủy đơn hàng.');
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(`/orders/${req.params.id}`);
};
