const router = require('express').Router();

router.use(require('./auth.routes'));
router.use('/seller', require('./seller.routes'));
router.use('/admin', require('./admin.routes'));
router.use(require('./shop.routes'));

module.exports = router;
