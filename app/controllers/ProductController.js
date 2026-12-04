// CONTROLLER — Sản phẩm: người mua xem/tìm kiếm, chủ shop quản lý, admin kiểm soát vi phạm
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { getErrors } = require('../core/middlewares/validate');
const { removeFiles } = require('../core/middlewares/upload');
const { BusinessError } = require('../core/utils/errors');
const { escapeRegex, backTo } = require('../core/utils/format');

const PAGE_SIZE = 12;
const SORTS = { newest: '-createdAt', price_asc: 'price', price_desc: '-price', name: 'name' };
const SELLER_LAYOUT = 'layouts/seller';
const ADMIN_LAYOUT = 'layouts/admin';
const uploadedNames = (req) => (req.files || []).map((f) => f.filename);

// ===== Người mua (công khai) =====

exports.list = async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  const sort = Object.hasOwn(SORTS, req.query.sort) ? req.query.sort : 'newest';
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);

  const filter = { status: 'active' };
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };

  let category = null;
  if (req.query.category) {
    category = await Category.findOne({ slug: String(req.query.category) }).lean();
    filter.category = category ? category._id : null;
  }

  const [products, total] = await Promise.all([
    Product.find(filter).sort(SORTS[sort]).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).populate('shop', 'name'),
    Product.countDocuments(filter),
  ]);

  res.render('products/list', {
    title: q ? `Kết quả cho "${q}"` : category ? category.name : 'Tất cả sản phẩm',
    products,
    total,
    q,
    sort,
    category,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  });
};

exports.detail = async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('shop', 'name description owner')
    .populate('category', 'name slug');
  if (!product || !product.isVisibleTo(req.user)) return next();

  const related = await Product.find({ category: product.category._id, status: 'active', _id: { $ne: product._id } })
    .limit(6)
    .populate('shop', 'name');
  res.render('products/detail', { title: product.name, product, related });
};

// ===== Chủ shop: sản phẩm của shop mình =====

async function renderForm(res, { product = null, errors = [], old = {}, status = 200 }) {
  const categories = await Category.find().sort('name').lean();
  res.status(status).render('products/form', {
    layout: SELLER_LAYOUT,
    title: product ? 'Sửa sản phẩm' : 'Thêm sản phẩm',
    product,
    categories,
    errors,
    old,
  });
}

exports.sellerList = async (req, res) => {
  const filter = { shop: req.shop._id };
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  const products = await Product.find(filter).sort('-createdAt').populate('category', 'name');
  res.render('products/seller-list', { layout: SELLER_LAYOUT, title: 'Sản phẩm của shop', products, q });
};

exports.showCreate = (req, res) => renderForm(res, {});

exports.create = async (req, res) => {
  const files = uploadedNames(req);
  const errors = getErrors(req);
  if (!errors.length) {
    try {
      await Product.createForShop(req.shop._id, req.body, files);
      req.flash('success', `Đã thêm sản phẩm "${req.body.name}".`);
      return res.redirect('/seller/products');
    } catch (err) {
      if (!(err instanceof BusinessError)) throw err;
      errors.push(err.message);
    }
  }
  removeFiles(files);
  renderForm(res, { errors, old: req.body, status: 422 });
};

exports.showEdit = async (req, res, next) => {
  const product = await Product.findOwned(req.params.id, req.shop._id);
  if (!product) return next();
  renderForm(res, { product, old: product.toObject() });
};

exports.update = async (req, res, next) => {
  const files = uploadedNames(req);
  const product = await Product.findOwned(req.params.id, req.shop._id);
  if (!product) {
    removeFiles(files);
    return next();
  }
  const errors = getErrors(req);
  if (!errors.length) {
    try {
      const removed = await product.updateDetails(req.body, {
        newImages: files,
        removeImages: [].concat(req.body.removeImages || []),
      });
      removeFiles(removed);
      req.flash('success', `Đã cập nhật sản phẩm "${product.name}".`);
      return res.redirect('/seller/products');
    } catch (err) {
      if (!(err instanceof BusinessError)) throw err;
      errors.push(err.message);
    }
  }
  removeFiles(files);
  renderForm(res, { product, errors, old: req.body, status: 422 });
};

exports.remove = async (req, res, next) => {
  const product = await Product.removeOwned(req.params.id, req.shop._id);
  if (!product) return next();
  removeFiles(product.images);
  req.flash('success', `Đã xóa sản phẩm "${product.name}".`);
  res.redirect('/seller/products');
};

// ===== Admin: kiểm soát sản phẩm vi phạm =====

exports.adminList = async (req, res) => {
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
  res.render('products/admin-list', {
    layout: ADMIN_LAYOUT,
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
