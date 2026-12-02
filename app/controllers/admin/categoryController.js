// CONTROLLER — Admin quản lý danh mục
const Category = require('../../models/Category');
const { getErrors } = require('../../core/middlewares/validate');
const { BusinessError } = require('../../core/utils/errors');

async function render(res, { errors = [], old = {}, status = 200 } = {}) {
  const categories = await Category.listWithProductCount();
  res.status(status).render('admin/categories', {
    layout: '_layouts/admin',
    title: 'Danh mục sản phẩm',
    categories,
    errors,
    old,
  });
}

exports.list = (req, res) => render(res);

exports.create = async (req, res) => {
  const errors = getErrors(req);
  if (!errors.length) {
    try {
      const category = await Category.createUnique(req.body.name);
      req.flash('success', `Đã thêm danh mục "${category.name}".`);
      return res.redirect('/admin/categories');
    } catch (err) {
      if (!(err instanceof BusinessError)) throw err;
      errors.push(err.message);
    }
  }
  render(res, { errors, old: req.body, status: 422 });
};

exports.remove = async (req, res) => {
  try {
    const category = await Category.removeIfEmpty(req.params.id);
    req.flash('success', `Đã xóa danh mục "${category.name}".`);
  } catch (err) {
    if (!(err instanceof BusinessError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/admin/categories');
};
