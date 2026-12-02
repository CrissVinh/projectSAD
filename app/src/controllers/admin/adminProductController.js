const Product = require('../../models/Product');
const Category = require('../../models/Category');
const mongoose = require('mongoose');
const { escapeRegex, backTo } = require('../../utils/format');

const LAYOUT = 'layouts/admin';

exports.list = async (req, res) => {
  const filter = {};
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  if (['active', 'hidden'].includes(req.query.status)) filter.status = req.query.status;
  const categoryId = mongoose.isValidObjectId(req.query.category) ? String(req.query.category) : '';
  if (categoryId) filter.category = categoryId;
  const [products, categories] = await Promise.all([
    Product.find(filter).sort('-createdAt').limit(200).populate('shop', 'name').populate('category', 'name'),
    Category.find().sort('name').lean(),
  ]);
  res.render('admin/products', {
    layout: LAYOUT, title: 'Kiểm soát sản phẩm', products, categories, q,
    status: req.query.status || '', categoryId,
  });
};

exports.toggleHide = async (req, res) => {
  const product = await Product.findById(req.params.id).catch(() => null);
  if (!product) req.flash('error', 'Không tìm thấy sản phẩm.');
  else {
    product.status = product.status === 'active' ? 'hidden' : 'active';
    await product.save();
    req.flash('success', `Đã ${product.status === 'hidden' ? 'ẩn' : 'hiện lại'} sản phẩm "${product.name}".`);
  }
  res.redirect(backTo(req, '/admin/products'));
};
