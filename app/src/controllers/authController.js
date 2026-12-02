const mongoose = require('mongoose');
const User = require('../models/User');
const Shop = require('../models/Shop');
const { getErrors } = require('../middlewares/validate');

const HOME_BY_ROLE = { buyer: '/', seller: '/seller', admin: '/admin/users' };

function startSession(req, user, redirectTo) {
  return new Promise((resolve, reject) => {
    // tạo session mới khi đăng nhập để chống session fixation
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = String(user._id);
      req.session.save((err2) => (err2 ? reject(err2) : resolve(redirectTo)));
    });
  });
}

exports.showRegister = (req, res) => {
  res.render('auth/register', { title: 'Đăng ký', errors: [], old: { role: req.query.role || 'buyer' } });
};

exports.register = async (req, res) => {
  const errors = getErrors(req);
  const { name, email, password, role, shopName, phone } = req.body;
  if (!errors.length && (await User.exists({ email }))) errors.push('Email đã được sử dụng.');
  if (errors.length) {
    return res.status(422).render('auth/register', { title: 'Đăng ký', errors, old: req.body });
  }

  const passwordHash = await User.hashPassword(password);
  const session = await mongoose.startSession();
  let user;
  try {
    await session.withTransaction(async () => {
      [user] = await User.create([{ name, email, passwordHash, role, phone: phone || '' }], { session });
      if (role === 'seller') await Shop.create([{ owner: user._id, name: shopName }], { session });
    });
  } finally {
    await session.endSession();
  }

  await startSession(req, user);
  req.flash('success', `Chào mừng ${user.name} đến với T7shop!`);
  res.redirect(HOME_BY_ROLE[user.role]);
};

exports.showLogin = (req, res) => {
  res.render('auth/login', { title: 'Đăng nhập', errors: [], old: {} });
};

exports.login = async (req, res) => {
  const errors = getErrors(req);
  const { email, password } = req.body;
  let user = null;
  if (!errors.length) {
    user = await User.findOne({ email });
    if (!user || !(await user.checkPassword(password))) errors.push('Email hoặc mật khẩu không đúng.');
    else if (user.isLocked) errors.push('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
  }
  if (errors.length) {
    return res.status(401).render('auth/login', { title: 'Đăng nhập', errors, old: { email } });
  }

  const returnTo = req.session.returnTo;
  await startSession(req, user);
  const safeReturn = returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : null;
  res.redirect(safeReturn || HOME_BY_ROLE[user.role]);
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('t7shop.sid');
    res.redirect('/');
  });
};
