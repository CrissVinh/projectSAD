// CONTROLLER — Thanh toán chuyển khoản VietQR (SePay xác nhận đã nhận tiền)
const Order = require('../models/Order');
const { BusinessError } = require('../core/utils/errors');

// Trang hiện mã VietQR cho cả nhóm đơn của 1 lần checkout
exports.showBankTransfer = async (req, res) => {
  const info = await Order.bankTransferInfo(req.user._id, req.params.groupId);
  if (!info) {
    req.flash('error', 'Không có đơn hàng nào cần thanh toán.');
    return res.redirect('/orders');
  }
  res.render('payments/bank-transfer', { title: 'Chuyển khoản', groupId: req.params.groupId, ...info });
};

// Trang chuyển khoản gọi định kỳ (JSON) để biết đã nhận tiền chưa
exports.status = async (req, res) => {
  try {
    res.json(await Order.checkBankPayment(req.user._id, req.params.groupId));
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    res.status(404).json({ error: err.message });
  }
};

// SePay báo có giao dịch. Phải trả {"success": true} thì SePay mới coi là đã nhận.
exports.sepayWebhook = async (req, res) => {
  try {
    await Order.handleSePayWebhook(req.get('authorization'), req.body);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    return res.status(401).json({ success: false, message: err.message });
  }
  res.json({ success: true });
};
