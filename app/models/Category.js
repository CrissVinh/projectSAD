const mongoose = require('mongoose');
const { slugify } = require('../core/utils/format');
const { BusinessError } = require('../core/utils/errors');

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
  slug: { type: String, required: true, unique: true },
});

categorySchema.pre('validate', function () {
  if (this.isModified('name')) this.slug = slugify(this.name);
});

// Thêm danh mục mới, không cho trùng (so theo slug: "Sách" trùng "sach")
categorySchema.statics.createUnique = async function (name) {
  if (await this.exists({ slug: slugify(name) })) throw new BusinessError('Danh mục đã tồn tại.');
  return this.create({ name });
};

// Chỉ xóa được danh mục chưa có sản phẩm
categorySchema.statics.removeIfEmpty = async function (categoryId) {
  const category = mongoose.isValidObjectId(categoryId) ? await this.findById(categoryId) : null;
  if (!category) throw new BusinessError('Không tìm thấy danh mục.');
  if (await mongoose.model('Product').exists({ category: category._id })) {
    throw new BusinessError('Danh mục đang có sản phẩm, không thể xóa.');
  }
  await category.deleteOne();
  return category;
};

// Danh mục kèm số sản phẩm (mọi trạng thái) — trang admin
categorySchema.statics.listWithProductCount = function () {
  return this.aggregate([
    { $lookup: { from: 'products', localField: '_id', foreignField: 'category', as: 'p' } },
    { $project: { name: 1, slug: 1, productCount: { $size: '$p' } } },
    { $sort: { name: 1 } },
  ]);
};

// Danh mục đang có sản phẩm hiển thị kèm số lượng — trang chủ
categorySchema.statics.listWithActiveProductCount = function () {
  return mongoose.model('Product').aggregate([
    { $match: { status: 'active' } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'cat' } },
    { $unwind: '$cat' },
    { $project: { name: '$cat.name', slug: '$cat.slug', count: 1 } },
    { $sort: { name: 1 } },
  ]);
};

module.exports = mongoose.model('Category', categorySchema);
