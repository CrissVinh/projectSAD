const router = require('express').Router();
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
router.get('/payment/:groupId', buyer, order.showPayment);
router.post('/payment/:groupId', buyer, v.mockPayment, order.pay);

// Đơn hàng của tôi
router.get('/orders', buyer, order.myOrders);
router.get('/orders/:id', buyer, order.orderDetail);
router.post('/orders/:id/cancel', buyer, order.cancel);

module.exports = router;
