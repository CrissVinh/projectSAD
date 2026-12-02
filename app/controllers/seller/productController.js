// CONTROLLER — Chủ shop quản lý sản phẩm
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const { getErrors } = require('../../core/middlewares/validate');
const { removeFiles } = require('../../core/middlewares/upload');
const { BusinessError } = require('../../core/utils/errors');
const { escapeRegex } = require('../../core/utils/format');

const LAYOUT = '_layouts/seller';
const uploadedNames = (req) => (req.files || []).map((f) => f.filename);

async function renderForm(res, { product = null, errors = [], old = {}, status = 200 }) {
  const categories = await Category.find().sort('name').lean();
  res.status(status).render('seller/product-form', {
    layout: LAYOUT,
    title: product ? 'Sửa sản phẩm' : 'Thêm sản phẩm',
    product,
    categories,
    errors,
    old,
  });
}

exports.list = async (req, res) => {
  const filter = { shop: req.shop._id };
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  const products = await Product.find(filter).sort('-createdAt').populate('category', 'name');
  res.render('seller/products', { layout: LAYOUT, title: 'Sản phẩm của shop', products, q });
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
