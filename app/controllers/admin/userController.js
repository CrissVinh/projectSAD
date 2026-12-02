// CONTROLLER — Admin quản lý tài khoản
const User = require('../../models/User');
const { BusinessError } = require('../../core/utils/errors');
const { escapeRegex, backTo } = require('../../core/utils/format');

const ROLES = ['buyer', 'seller', 'admin'];

exports.list = async (req, res) => {
  const filter = {};
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }];
  }
  if (ROLES.includes(req.query.role)) filter.role = req.query.role;
  const users = await User.find(filter).sort('-createdAt').select('-passwordHash');
  res.render('admin/users', { layout: '_layouts/admin', title: 'Quản lý tài khoản', users, q, role: filter.role || '' });
};

exports.toggleLock = async (req, res) => {
  try {
    const user = await User.toggleLock(req.params.id);
    req.flash('success', `Đã ${user.isLocked ? 'khóa' : 'mở khóa'} tài khoản ${user.email}.`);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(backTo(req, '/admin/users'));
};
