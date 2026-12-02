const Product = require('../../models/Product');
const Category = require('../../models/Category');
const Cart = require('../../models/Cart');
const Order = require('../../models/Order');
const { getErrors } = require('../../middlewares/validate');
const { removeFiles } = require('../../middlewares/upload');
const { escapeRegex } = require('../../utils/format');

const LAYOUT = 'layouts/seller';

// Chỉ lấy sản phẩm thuộc shop của người bán đang đăng nhập
function findMine(req) {
  return Product.findOne({ _id: req.params.id, shop: req.shop._id });
}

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

exports.dashboard = async (req, res) => {
  const shopId = req.shop._id;
  const [productCount, outOfStock, statusCounts, revenue, recentOrders] = await Promise.all([
    Product.countDocuments({ shop: shopId }),
    Product.countDocuments({ shop: shopId, stock: 0 }),
    Order.aggregate([{ $match: { shop: shopId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { shop: shopId, status: 'delivered' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]),
    Order.find({ shop: shopId }).sort('-createdAt').limit(5).populate('buyer', 'name'),
  ]);
  const counts = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));
  res.render('seller/dashboard', {
    layout: LAYOUT,
    title: 'Kênh người bán',
    productCount,
    outOfStock,
    counts,
    revenue: revenue[0] ? revenue[0].total : 0,
    recentOrders,
  });
};

exports.list = async (req, res) => {
  const filter = { shop: req.shop._id };
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  const products = await Product.find(filter).sort('-createdAt').populate('category', 'name');
  res.render('seller/products', { layout: LAYOUT, title: 'Sản phẩm của shop', products, q });
};

exports.showCreate = (req, res) => renderForm(res, {});

exports.create = async (req, res) => {
  const errors = getErrors(req);
  const files = (req.files || []).map((f) => f.filename);
  if (!errors.length && !(await Category.exists({ _id: req.body.category }))) errors.push('Danh mục không tồn tại.');
  if (errors.length) {
    removeFiles(files);
    return renderForm(res, { errors, old: req.body, status: 422 });
  }
  const { name, description, price, stock, category } = req.body;
  await Product.create({ shop: req.shop._id, name, description, price, stock, category, images: files });
  req.flash('success', `Đã thêm sản phẩm "${name}".`);
  res.redirect('/seller/products');
};

exports.showEdit = async (req, res, next) => {
  const product = await findMine(req);
  if (!product) return next();
  renderForm(res, { product, old: product.toObject() });
};

exports.update = async (req, res, next) => {
  const product = await findMine(req);
  const files = (req.files || []).map((f) => f.filename);
  if (!product) {
    removeFiles(files);
    return next();
  }
  const errors = getErrors(req);
  if (!errors.length && !(await Category.exists({ _id: req.body.category }))) errors.push('Danh mục không tồn tại.');
  if (errors.length) {
    removeFiles(files);
    return renderForm(res, { product, errors, old: req.body, status: 422 });
  }

  const { name, description, price, stock, category } = req.body;
  // Xóa các ảnh được đánh dấu, thêm ảnh mới (tối đa 5 ảnh)
  const toRemove = [].concat(req.body.removeImages || []).filter((img) => product.images.includes(img));
  const images = product.images.filter((img) => !toRemove.includes(img)).concat(files);
  if (images.length > 5) {
    removeFiles(files);
    return renderForm(res, { product, errors: ['Một sản phẩm tối đa 5 ảnh.'], old: req.body, status: 422 });
  }

  Object.assign(product, { name, description, price, stock, category, images });
  await product.save();
  removeFiles(toRemove);
  req.flash('success', `Đã cập nhật sản phẩm "${name}".`);
  res.redirect('/seller/products');
};

exports.remove = async (req, res, next) => {
  const product = await findMine(req);
  if (!product) return next();
  await Product.deleteOne({ _id: product._id });
  await Cart.updateMany({}, { $pull: { items: { product: product._id } } });
  removeFiles(product.images); // đơn hàng cũ vẫn giữ snapshot tên & giá
  req.flash('success', `Đã xóa sản phẩm "${product.name}".`);
  res.redirect('/seller/products');
};
