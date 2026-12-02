const mongoose = require('mongoose');
const Order = require('../../models/Order');

const LAYOUT = 'layouts/seller';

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
    nextStatuses: Order.NEXT_STATUS[order.status],
  });
};

exports.updateStatus = async (req, res) => {
  const { status } = req.body;
  const session = await mongoose.startSession();
  let message = null;
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({ _id: req.params.id, shop: req.shop._id }).session(session);
      if (!order) return (message = 'Không tìm thấy đơn hàng.');
      if (!Order.isValidStatus(status) || !order.canTransitionTo(status)) return (message = 'Không thể chuyển sang trạng thái này.');
      if (status === 'cancelled') return order.cancel(session); // hoàn tồn kho
      order.status = status;
      if (status === 'delivered' && order.paymentMethod === 'cod') order.paymentStatus = 'paid';
      await order.save({ session });
    });
  } finally {
    await session.endSession();
  }
  if (message) req.flash('error', message);
  else req.flash('success', 'Đã cập nhật trạng thái đơn hàng.');
  res.redirect(`/seller/orders/${req.params.id}`);
};
