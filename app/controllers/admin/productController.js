// CONTROLLER — Admin kiểm soát sản phẩm vi phạm
const mongoose = require('mongoose');
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const { BusinessError } = require('../../core/utils/errors');
const { escapeRegex, backTo } = require('../../core/utils/format');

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
    layout: '_layouts/admin',
    title: 'Kiểm soát sản phẩm',
    products,
    categories,
    q,
    status: filter.status || '',
    categoryId,
  });
};

exports.toggleHide = async (req, res) => {
  try {
    const product = await Product.toggleHidden(req.params.id);
    req.flash('success', `Đã ${product.status === 'hidden' ? 'ẩn' : 'hiện lại'} sản phẩm "${product.name}".`);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(backTo(req, '/admin/products'));
};
