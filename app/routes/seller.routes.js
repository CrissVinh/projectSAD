const router = require('express').Router();
const dashboard = require('../controllers/DashboardController');
const products = require('../controllers/ProductController');
const orders = require('../controllers/OrderController');
const v = require('../core/validators');
const { requireRole } = require('../core/middlewares/auth');
const { loadMyShop } = require('../core/middlewares/shop');
const { productImages } = require('../core/middlewares/upload');

router.use(requireRole('seller'), loadMyShop);

router.get('/', dashboard.dashboard);

router.get('/products', products.sellerList);
router.get('/products/new', products.showCreate);
router.post('/products/new', productImages, v.product, products.create);
router.get('/products/:id/edit', products.showEdit);
router.post('/products/:id/edit', productImages, v.product, products.update);
router.post('/products/:id/delete', products.remove);

router.get('/orders', orders.sellerList);
router.get('/orders/:id', orders.sellerDetail);
router.post('/orders/:id/status', orders.updateStatus);

module.exports = router;
