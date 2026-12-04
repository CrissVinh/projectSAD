const router = require('express').Router();
const users = require('../controllers/UserController');
const products = require('../controllers/ProductController');
const categories = require('../controllers/CategoryController');
const refunds = require('../controllers/RefundController');
const v = require('../core/validators');
const { requireRole } = require('../core/middlewares/auth');

router.use(requireRole('admin'));

router.get('/', (req, res) => res.redirect('/admin/users'));
router.get('/users', users.list);
router.post('/users/:id/lock', users.toggleLock);

router.get('/products', products.adminList);
router.post('/products/:id/hide', products.toggleHide);

router.get('/categories', categories.list);
router.post('/categories', v.category, categories.create);
router.post('/categories/:id/delete', categories.remove);

router.get('/refunds', refunds.list);
router.post('/refunds/:id/done', refunds.markDone);

module.exports = router;
