const router = require('express').Router();
const home = require('../controllers/homeController');
const product = require('../controllers/productController');
const cart = require('../controllers/cartController');
const order = require('../controllers/orderController');
const v = require('../validators');
const { requireRole } = require('../middlewares/auth');

const buyer = requireRole('buyer');

router.get('/', home.home);
router.get('/health', home.health);

router.get('/products', product.list);
router.get('/products/:id', product.detail);

router.get('/cart', buyer, cart.show);
router.post('/cart/add', buyer, cart.add);
router.post('/cart/update', buyer, cart.update);
router.post('/cart/remove', buyer, cart.remove);

router.get('/checkout', buyer, order.showCheckout);
router.post('/checkout', buyer, v.checkout, order.placeOrder);

router.get('/payment/:groupId', buyer, order.showPayment);
router.post('/payment/:groupId', buyer, v.mockPayment, order.pay);

router.get('/orders', buyer, order.myOrders);
router.get('/orders/:id', buyer, order.orderDetail);
router.post('/orders/:id/cancel', buyer, order.cancel);

module.exports = router;
