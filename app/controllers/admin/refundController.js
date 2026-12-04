// CONTROLLER — Admin xử lý hoàn tiền cho đơn chuyển khoản đã bị hủy
const Order = require('../../models/Order');
const { BusinessError } = require('../../core/utils/errors');

exports.list = async (req, res) => {
  const orders = await Order.listRefundPending();
  res.render('admin/refunds', { layout: '_layouts/admin', title: 'Chờ hoàn tiền', orders });
};

exports.markDone = async (req, res) => {
  try {
    await Order.markRefunded(req.params.id);
    req.flash('success', 'Đã ghi nhận hoàn tiền cho đơn hàng.');
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/admin/refunds');
};
