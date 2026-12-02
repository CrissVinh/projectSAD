// Gộp các nhóm route. Mỗi file route chỉ ánh xạ URL -> middleware -> controller.
const router = require('express').Router();

router.use(require('./auth.routes'));
router.use('/seller', require('./seller.routes'));
router.use('/admin', require('./admin.routes'));
router.use(require('./buyer.routes'));

module.exports = router;
