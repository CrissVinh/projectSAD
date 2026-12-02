// CONTROLLER — Danh sách, tìm kiếm & chi tiết sản phẩm
const Product = require('../../models/Product');
const Category = require('../../models/Category');
const { escapeRegex } = require('../../core/utils/format');

const PAGE_SIZE = 12;
const SORTS = { newest: '-createdAt', price_asc: 'price', price_desc: '-price', name: 'name' };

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

  res.render('buyer/product-list', {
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
  res.render('buyer/product-detail', { title: product.name, product, related });
};
