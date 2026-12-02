const router = require('express').Router();
const products = require('../controllers/seller/sellerProductController');
const orders = require('../controllers/seller/sellerOrderController');
const v = require('../validators');
const { requireRole } = require('../middlewares/auth');
const { loadMyShop } = require('../middlewares/shop');
const { productImages } = require('../middlewares/upload');

router.use(requireRole('seller'), loadMyShop);

router.get('/', products.dashboard);

router.get('/products', products.list);
router.get('/products/new', products.showCreate);
router.post('/products/new', productImages, v.product, products.create);
router.get('/products/:id/edit', products.showEdit);
router.post('/products/:id/edit', productImages, v.product, products.update);
router.post('/products/:id/delete', products.remove);

router.get('/orders', orders.list);
router.get('/orders/:id', orders.detail);
router.post('/orders/:id/status', orders.updateStatus);

module.exports = router;
