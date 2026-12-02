const mongoose = require('mongoose');

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
  },
  { timestamps: true }
);

cartSchema.statics.getOrCreate = async function (userId) {
  return (await this.findOne({ user: userId })) || this.create({ user: userId, items: [] });
};

cartSchema.methods.quantityOf = function (productId) {
  const item = this.items.find((i) => String(i.product._id || i.product) === String(productId));
  return item ? item.quantity : 0;
};

cartSchema.methods.setQuantity = function (productId, quantity) {
  const idx = this.items.findIndex((i) => String(i.product._id || i.product) === String(productId));
  if (quantity <= 0) {
    if (idx >= 0) this.items.splice(idx, 1);
  } else if (idx >= 0) {
    this.items[idx].quantity = quantity;
  } else {
    this.items.push({ product: productId, quantity });
  }
};

module.exports = mongoose.model('Cart', cartSchema);
