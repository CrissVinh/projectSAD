const express = require('express');
const router = express.Router();
const home = require('../controllers/HomeController');
const product = require('../controllers/ProductController');
const cart = require('../controllers/CartController');
const order = require('../controllers/OrderController');
const payment = require('../controllers/PaymentController');
const v = require('../core/validators');
const { requireRole } = require('../core/middlewares/auth');

const buyer = requireRole('buyer');

// Công khai
router.get('/', home.home);
router.get('/products', product.list);
router.get('/products/:id', product.detail);

// Giỏ hàng
router.get('/cart', buyer, cart.show);
router.post('/cart/add', buyer, cart.add);
router.post('/cart/update', buyer, cart.update);
router.post('/cart/remove', buyer, cart.remove);

// Đặt hàng & thanh toán
router.get('/checkout', buyer, order.showCheckout);
router.post('/checkout', buyer, v.checkout, order.placeOrder);
// Chuyển khoản VietQR: trang hiện mã QR + API trạng thái; webhook SePay gọi server-to-server (không có session)
const webhookJson = express.json({ limit: '20kb' });
// JSON hỏng thì trả 400 dạng JSON (không render trang lỗi HTML cho máy gọi)
const parseWebhook = (req, res, next) =>
  webhookJson(req, res, (err) => (err ? res.status(400).json({ success: false, message: 'JSON không hợp lệ' }) : next()));
router.post('/payment/sepay/webhook', parseWebhook, payment.sepayWebhook);
router.get('/payment/:groupId', buyer, payment.showBankTransfer);
router.get('/payment/:groupId/status', buyer, payment.status);

// Đơn hàng của tôi
router.get('/orders', buyer, order.myOrders);
router.get('/orders/:id', buyer, order.myOrderDetail);
router.post('/orders/:id/cancel', buyer, order.cancelByBuyer);

module.exports = router;
