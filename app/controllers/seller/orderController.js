// CONTROLLER — Chủ shop xử lý đơn hàng
const Order = require('../../models/Order');
const { BusinessError } = require('../../core/utils/errors');

const LAYOUT = '_layouts/seller';

exports.list = async (req, res) => {
  const filter = { shop: req.shop._id };
  if (Order.isValidStatus(req.query.status)) filter.status = req.query.status;
  const orders = await Order.find(filter).sort('-createdAt').populate('buyer', 'name email');
  res.render('seller/orders', { layout: LAYOUT, title: 'Đơn hàng của shop', orders, status: filter.status || '' });
};

exports.detail = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.id, shop: req.shop._id }).populate('buyer', 'name email phone');
  if (!order) return next();
  res.render('seller/order-detail', {
    layout: LAYOUT,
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
