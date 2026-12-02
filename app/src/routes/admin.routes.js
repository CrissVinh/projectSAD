const router = require('express').Router();
const users = require('../controllers/admin/adminUserController');
const products = require('../controllers/admin/adminProductController');
const categories = require('../controllers/admin/adminCategoryController');
const v = require('../validators');
const { requireRole } = require('../middlewares/auth');

router.use(requireRole('admin'));

router.get('/', (req, res) => res.redirect('/admin/users'));
router.get('/users', users.list);
router.post('/users/:id/lock', users.toggleLock);

router.get('/products', products.list);
router.post('/products/:id/hide', products.toggleHide);

router.get('/categories', categories.list);
router.post('/categories', v.category, categories.create);
router.post('/categories/:id/delete', categories.remove);

module.exports = router;
