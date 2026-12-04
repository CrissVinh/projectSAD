const router = require('express').Router();
const users = require('../controllers/admin/userController');
const products = require('../controllers/admin/productController');
const categories = require('../controllers/admin/categoryController');
const refunds = require('../controllers/admin/refundController');
const v = require('../core/validators');
const { requireRole } = require('../core/middlewares/auth');

router.use(requireRole('admin'));

router.get('/', (req, res) => res.redirect('/admin/users'));
router.get('/users', users.list);
router.post('/users/:id/lock', users.toggleLock);

router.get('/products', products.list);
router.post('/products/:id/hide', products.toggleHide);

router.get('/categories', categories.list);
router.post('/categories', v.category, categories.create);
router.post('/categories/:id/delete', categories.remove);

router.get('/refunds', refunds.list);
router.post('/refunds/:id/done', refunds.markDone);

module.exports = router;
