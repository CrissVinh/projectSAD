const User = require('../../models/User');

// Nạp user đang đăng nhập từ session; tài khoản bị khóa sẽ bị đăng xuất ngay.
async function loadUser(req, res, next) {
  req.user = null;
  if (!req.session.userId) return next();

  const user = await User.findById(req.session.userId);
  if (!user || user.isLocked) {
    const locked = user && user.isLocked;
    return req.session.regenerate((err) => {
      if (err) return next(err);
      if (locked) req.flash('error', 'Tài khoản của bạn đã bị khóa.');
      res.redirect('/login');
    });
  }
  req.user = user;
  next();
}

function requireLogin(req, res, next) {
  if (req.user) return next();
  req.flash('error', 'Vui lòng đăng nhập để tiếp tục.');
  req.session.returnTo = req.originalUrl;
  res.redirect('/login');
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return requireLogin(req, res, next);
    if (roles.includes(req.user.role)) return next();
    res.status(403).render('_errors/403', { title: 'Không có quyền truy cập' });
  };
}

function requireGuest(req, res, next) {
  if (!req.user) return next();
  res.redirect('/');
}

module.exports = { loadUser, requireLogin, requireRole, requireGuest };
