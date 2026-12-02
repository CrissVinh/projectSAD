// CONTROLLER — Đăng ký / đăng nhập / đăng xuất
const User = require('../../models/User');
const { getErrors } = require('../../core/middlewares/validate');
const { BusinessError } = require('../../core/utils/errors');
const { isSafePath } = require('../../core/utils/format');

const HOME_BY_ROLE = { buyer: '/', seller: '/seller', admin: '/admin/users' };

// Tạo session mới khi đăng nhập (chống session fixation)
function signIn(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = String(user._id);
      req.session.save((err2) => (err2 ? reject(err2) : resolve()));
    });
  });
}

exports.showRegister = (req, res) => {
  res.render('auth/register', { title: 'Đăng ký', errors: [], old: { role: req.query.role || 'buyer' } });
};

exports.register = async (req, res) => {
  const errors = getErrors(req);
  let user;
  if (!errors.length) {
    try {
      user = await User.register(req.body);
    } catch (err) {
      if (!(err instanceof BusinessError)) throw err;
      errors.push(err.message);
    }
  }
  if (errors.length) return res.status(422).render('auth/register', { title: 'Đăng ký', errors, old: req.body });

  await signIn(req, user);
  req.flash('success', `Chào mừng ${user.name} đến với T7shop!`);
  res.redirect(HOME_BY_ROLE[user.role]);
};

exports.showLogin = (req, res) => {
  res.render('auth/login', { title: 'Đăng nhập', errors: [], old: {} });
};

exports.login = async (req, res) => {
  const errors = getErrors(req);
  let user;
  if (!errors.length) {
    try {
      user = await User.authenticate(req.body.email, req.body.password);
    } catch (err) {
      if (!(err instanceof BusinessError)) throw err;
      errors.push(err.message);
    }
  }
  if (errors.length) {
    return res.status(401).render('auth/login', { title: 'Đăng nhập', errors, old: { email: req.body.email } });
  }

  const returnTo = req.session.returnTo;
  await signIn(req, user);
  res.redirect(isSafePath(returnTo) ? returnTo : HOME_BY_ROLE[user.role]);
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('t7shop.sid');
    res.redirect('/');
  });
};
