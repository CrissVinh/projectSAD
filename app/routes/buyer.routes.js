const express = require('express');
const router = express.Router();
const home = require('../controllers/buyer/homeController');
const product = require('../controllers/buyer/productController');
const cart = require('../controllers/buyer/cartController');
const order = require('../controllers/buyer/orderController');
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
router.post('/payment/sepay/webhook', parseWebhook, order.sepayWebhook);
router.get('/payment/:groupId', buyer, order.showPayment);
router.get('/payment/:groupId/status', buyer, order.paymentStatus);

// Đơn hàng của tôi
router.get('/orders', buyer, order.myOrders);
router.get('/orders/:id', buyer, order.orderDetail);
router.post('/orders/:id/cancel', buyer, order.cancel);

module.exports = router;
