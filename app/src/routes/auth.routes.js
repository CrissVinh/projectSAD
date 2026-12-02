const router = require('express').Router();
const auth = require('../controllers/authController');
const v = require('../validators');
const { requireGuest, requireLogin } = require('../middlewares/auth');

router.get('/register', requireGuest, auth.showRegister);
router.post('/register', requireGuest, v.register, auth.register);
router.get('/login', requireGuest, auth.showLogin);
router.post('/login', requireGuest, v.login, auth.login);
router.post('/logout', requireLogin, auth.logout);

module.exports = router;
