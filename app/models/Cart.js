const mongoose = require('mongoose');
const { BusinessError } = require('../core/utils/errors');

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

const sameId = (a, b) => String((a && a._id) || a) === String((b && b._id) || b);

// ---------- Truy vấn ----------

cartSchema.statics.getOrCreate = async function (userId) {
  return (await this.findOne({ user: userId })) || this.create({ user: userId, items: [] });
};

// Giỏ hàng kèm thông tin sản phẩm + shop; tự loại bỏ sản phẩm đã bị xóa
cartSchema.statics.loadForUser = async function (userId) {
  const cart = await this.getOrCreate(userId);
  await cart.populate({ path: 'items.product', populate: { path: 'shop', select: 'name' } });
  if (cart.items.some((i) => !i.product)) {
    cart.items = cart.items.filter((i) => i.product);
    await cart.save();
  }
  return cart;
};

cartSchema.statics.countItems = async function (userId) {
  const cart = await this.findOne({ user: userId }).lean();
  return cart ? cart.items.reduce((s, i) => s + i.quantity, 0) : 0;
};

// ---------- Thao tác giỏ hàng ----------

cartSchema.methods.quantityOf = function (productId) {
  const item = this.items.find((i) => sameId(i.product, productId));
  return item ? item.quantity : 0;
};

cartSchema.methods.setQuantity = function (productId, quantity) {
  const idx = this.items.findIndex((i) => sameId(i.product, productId));
  if (quantity <= 0) {
    if (idx >= 0) this.items.splice(idx, 1);
  } else if (idx >= 0) {
    this.items[idx].quantity = quantity;
  } else {
    this.items.push({ product: productId, quantity });
  }
};

async function findBuyableProduct(productId) {
  const product = mongoose.isValidObjectId(productId) ? await mongoose.model('Product').findById(productId) : null;
  if (!product || !product.isAvailable) throw new BusinessError('Sản phẩm không tồn tại hoặc đã hết hàng.');
  return product;
}

function assertEnoughStock(product, quantity) {
  if (quantity > product.stock) throw new BusinessError(`Chỉ còn ${product.stock} sản phẩm "${product.name}" trong kho.`);
}

// Thêm sản phẩm (cộng dồn số lượng). Trả về sản phẩm đã thêm.
cartSchema.statics.addProduct = async function (userId, productId, quantity) {
  const product = await findBuyableProduct(productId);
  const cart = await this.getOrCreate(userId);
  const newQty = cart.quantityOf(product._id) + quantity;
  assertEnoughStock(product, newQty);
  cart.setQuantity(product._id, newQty);
  await cart.save();
  return product;
};

// Đặt lại số lượng; số lượng <= 0 thì xóa khỏi giỏ
cartSchema.statics.updateQuantity = async function (userId, productId, quantity) {
  if (!Number.isInteger(quantity)) throw new BusinessError('Số lượng không hợp lệ.');
  const product = mongoose.isValidObjectId(productId) ? await mongoose.model('Product').findById(productId) : null;
  if (!product) throw new BusinessError('Sản phẩm không tồn tại.');
  if (quantity > 0) assertEnoughStock(product, quantity);
  const cart = await this.getOrCreate(userId);
  cart.setQuantity(product._id, quantity);
  await cart.save();
};

cartSchema.statics.removeProduct = async function (userId, productId) {
  const cart = await this.getOrCreate(userId);
  cart.setQuantity(productId, 0);
  await cart.save();
};

// ---------- Tính toán (giỏ đã populate) ----------

const lineOk = (i) => i.product.isAvailable && i.quantity <= i.product.stock;

// Nhóm sản phẩm theo shop: [{ shop, items, subtotal }]
cartSchema.methods.groupByShop = function () {
  const map = new Map();
  for (const item of this.items) {
    const shop = item.product.shop;
    const key = String(shop._id);
    if (!map.has(key)) map.set(key, { shop, items: [], subtotal: 0 });
    const group = map.get(key);
    group.items.push(item);
    if (item.product.isAvailable) group.subtotal += item.product.price * item.quantity;
  }
  return [...map.values()];
};

cartSchema.methods.summary = function () {
  return {
    total: this.items.reduce((s, i) => s + (i.product.isAvailable ? i.product.price * i.quantity : 0), 0),
    itemCount: this.items.length,
    hasProblem: this.items.some((i) => !lineOk(i)),
  };
};

// Ném lỗi nếu giỏ trống hoặc có sản phẩm không mua được
cartSchema.methods.assertReadyForCheckout = function () {
  if (!this.items.length) throw new BusinessError('Giỏ hàng đang trống.');
  const problem = this.items.find((i) => !lineOk(i));
  if (problem) {
    throw new BusinessError(
      `Sản phẩm "${problem.product.name}" đã hết hàng hoặc không đủ số lượng. Vui lòng cập nhật giỏ hàng.`
    );
  }
};

module.exports = mongoose.model('Cart', cartSchema);
