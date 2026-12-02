const Category = require('../../models/Category');
const Product = require('../../models/Product');
const { getErrors } = require('../../middlewares/validate');
const { slugify } = require('../../utils/format');

const LAYOUT = 'layouts/admin';

async function render(res, { errors = [], old = {}, status = 200 } = {}) {
  const categories = await Category.aggregate([
    { $lookup: { from: 'products', localField: '_id', foreignField: 'category', as: 'p' } },
    { $project: { name: 1, slug: 1, productCount: { $size: '$p' } } },
    { $sort: { name: 1 } },
  ]);
  res.status(status).render('admin/categories', { layout: LAYOUT, title: 'Danh mục sản phẩm', categories, errors, old });
}

exports.list = (req, res) => render(res);

exports.create = async (req, res) => {
  const errors = getErrors(req);
  const name = req.body.name;
  if (!errors.length && (await Category.exists({ slug: slugify(name) }))) errors.push('Danh mục đã tồn tại.');
  if (errors.length) return render(res, { errors, old: req.body, status: 422 });
  await Category.create({ name });
  req.flash('success', `Đã thêm danh mục "${name}".`);
  res.redirect('/admin/categories');
};

exports.remove = async (req, res) => {
  const category = await Category.findById(req.params.id).catch(() => null);
  if (!category) req.flash('error', 'Không tìm thấy danh mục.');
  else if (await Product.exists({ category: category._id })) req.flash('error', 'Danh mục đang có sản phẩm, không thể xóa.');
  else {
    await category.deleteOne();
    req.flash('success', `Đã xóa danh mục "${category.name}".`);
  }
  res.redirect('/admin/categories');
};
