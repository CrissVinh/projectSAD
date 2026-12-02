const mongoose = require('mongoose');
const { BusinessError } = require('../core/utils/errors');

const MAX_IMAGES = 5;

const productSchema = new mongoose.Schema(
  {
    shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: '', maxlength: 5000 },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    images: [{ type: String }],
    // active: đang bán; hidden: bị admin ẩn do vi phạm
    status: { type: String, enum: ['active', 'hidden'], default: 'active', index: true },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', description: 'text' });

productSchema.virtual('mainImage').get(function () {
  return this.images && this.images.length ? `/uploads/${this.images[0]}` : '/img/no-image.svg';
});

productSchema.virtual('isAvailable').get(function () {
  return this.status === 'active' && this.stock > 0;
});

productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

// ---------- Tồn kho ----------

// Trừ tồn kho an toàn (chỉ trừ khi đủ hàng). Trả về true nếu thành công.
productSchema.statics.decreaseStock = async function (productId, quantity, session) {
  const result = await this.updateOne(
    { _id: productId, status: 'active', stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { session }
  );
  return result.modifiedCount === 1;
};

productSchema.statics.increaseStock = function (productId, quantity, session) {
  return this.updateOne({ _id: productId }, { $inc: { stock: quantity } }, { session });
};

// ---------- Quyền xem ----------

// Sản phẩm bị ẩn chỉ admin và chủ shop sở hữu xem được (shop cần được populate kèm owner)
productSchema.methods.isVisibleTo = function (user) {
  if (this.status === 'active') return true;
  if (!user) return false;
  if (user.role === 'admin') return true;
  const ownerId = this.shop && (this.shop.owner || this.shop);
  return user.role === 'seller' && String(ownerId) === String(user._id);
};

// ---------- Chủ shop quản lý sản phẩm ----------

async function assertCategoryExists(categoryId) {
  if (!(await mongoose.model('Category').exists({ _id: categoryId }))) {
    throw new BusinessError('Danh mục không tồn tại.');
  }
}

// Chỉ tìm sản phẩm thuộc shop đang đăng nhập
productSchema.statics.findOwned = function (productId, shopId) {
  if (!mongoose.isValidObjectId(productId)) return null;
  return this.findOne({ _id: productId, shop: shopId });
};

productSchema.statics.createForShop = async function (shopId, { name, description, price, stock, category }, images = []) {
  await assertCategoryExists(category);
  if (images.length > MAX_IMAGES) throw new BusinessError(`Một sản phẩm tối đa ${MAX_IMAGES} ảnh.`);
  return this.create({ shop: shopId, name, description, price, stock, category, images });
};

// Cập nhật thông tin + ảnh. Trả về danh sách ảnh bị gỡ để tầng ngoài xóa file.
productSchema.methods.updateDetails = async function (
  { name, description, price, stock, category },
  { newImages = [], removeImages = [] } = {}
) {
  await assertCategoryExists(category);
  const removed = removeImages.filter((img) => this.images.includes(img));
  const images = this.images.filter((img) => !removed.includes(img)).concat(newImages);
  if (images.length > MAX_IMAGES) throw new BusinessError(`Một sản phẩm tối đa ${MAX_IMAGES} ảnh.`);
  Object.assign(this, { name, description, price, stock, category, images });
  await this.save();
  return removed;
};

// Xóa sản phẩm và gỡ khỏi mọi giỏ hàng. Đơn cũ vẫn giữ snapshot tên & giá.
productSchema.statics.removeOwned = async function (productId, shopId) {
  const product = await this.findOwned(productId, shopId);
  if (!product) return null;
  await this.deleteOne({ _id: product._id });
  await mongoose.model('Cart').updateMany({}, { $pull: { items: { product: product._id } } });
  return product;
};

// ---------- Admin ----------

productSchema.statics.toggleHidden = async function (productId) {
  const product = mongoose.isValidObjectId(productId) ? await this.findById(productId) : null;
  if (!product) throw new BusinessError('Không tìm thấy sản phẩm.');
  product.status = product.status === 'active' ? 'hidden' : 'active';
  await product.save();
  return product;
};

productSchema.statics.MAX_IMAGES = MAX_IMAGES;

module.exports = mongoose.model('Product', productSchema);
