const User = require('../../models/User');
const { escapeRegex } = require('../../utils/format');

const LAYOUT = 'layouts/admin';

exports.list = async (req, res) => {
  const filter = {};
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }];
  }
  if (['buyer', 'seller', 'admin'].includes(req.query.role)) filter.role = req.query.role;
  const users = await User.find(filter).sort('-createdAt').select('-passwordHash');
  res.render('admin/users', { layout: LAYOUT, title: 'Quản lý tài khoản', users, q, role: req.query.role || '' });
};

exports.toggleLock = async (req, res) => {
  const user = await User.findById(req.params.id).catch(() => null);
  if (!user) req.flash('error', 'Không tìm thấy tài khoản.');
  else if (user.role === 'admin') req.flash('error', 'Không thể khóa tài khoản admin.');
  else {
    user.isLocked = !user.isLocked;
    await user.save();
    req.flash('success', `Đã ${user.isLocked ? 'khóa' : 'mở khóa'} tài khoản ${user.email}.`);
  }
  res.redirect(req.get('Referer') || '/admin/users');
};
