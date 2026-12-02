const mongoose = require('mongoose');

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

// Trừ tồn kho an toàn (chỉ trừ khi đủ hàng). Trả về true nếu thành công.
productSchema.statics.decreaseStock = async function (productId, quantity, session) {
  const res = await this.updateOne(
    { _id: productId, status: 'active', stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { session }
  );
  return res.modifiedCount === 1;
};

productSchema.statics.increaseStock = function (productId, quantity, session) {
  return this.updateOne({ _id: productId }, { $inc: { stock: quantity } }, { session });
};

module.exports = mongoose.model('Product', productSchema);
