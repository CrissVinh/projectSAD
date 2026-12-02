const crypto = require('crypto');
const mongoose = require('mongoose');
const { BusinessError } = require('../core/utils/errors');
const { runInTransaction } = require('../core/utils/transaction');

const ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'];

// Trạng thái kế tiếp hợp lệ mà chủ shop được chuyển tới
const NEXT_STATUS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipping'],
  shipping: ['delivered'],
  delivered: [],
  cancelled: [],
};

const orderSchema = new mongoose.Schema(
  {
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    // Mã nhóm thanh toán: các đơn tách ra từ cùng 1 lần checkout dùng chung mã này
    paymentGroup: { type: String, required: true, index: true },
    items: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
        name: { type: String, required: true }, // snapshot tại thời điểm đặt
        price: { type: Number, required: true }, // snapshot tại thời điểm đặt
        image: { type: String, default: '' },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    totalAmount: { type: Number, required: true, min: 0 },
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      address: { type: String, required: true },
    },
    note: { type: String, default: '', maxlength: 500 },
    paymentMethod: { type: String, enum: ['cod', 'online_mock'], required: true },
    paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refunded'], default: 'unpaid' },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
  },
  { timestamps: true }
);

orderSchema.virtual('code').get(function () {
  return 'T7-' + String(this._id).slice(-8).toUpperCase();
});
orderSchema.virtual('canBuyerCancel').get(function () {
  return this.status === 'pending' && this.paymentStatus === 'unpaid';
});
orderSchema.virtual('needsOnlinePayment').get(function () {
  return this.paymentMethod === 'online_mock' && this.paymentStatus === 'unpaid' && this.status !== 'cancelled';
});
orderSchema.set('toObject', { virtuals: true });
orderSchema.set('toJSON', { virtuals: true });

// Dùng Object.hasOwn để "?status=constructor" (thuộc tính prototype) không bị coi là hợp lệ
orderSchema.statics.isValidStatus = (s) => typeof s === 'string' && Object.hasOwn(NEXT_STATUS, s);

orderSchema.methods.canTransitionTo = function (status) {
  return (NEXT_STATUS[this.status] || []).includes(status);
};

orderSchema.methods.nextStatuses = function () {
  return NEXT_STATUS[this.status] || [];
};

// Hủy đơn, hoàn lại tồn kho; đơn đã thanh toán thì chuyển sang "đã hoàn tiền" (gọi bên trong transaction)
orderSchema.methods.cancel = async function (session) {
  const Product = mongoose.model('Product');
  for (const item of this.items) {
    if (item.product) await Product.increaseStock(item.product, item.quantity, session);
  }
  this.status = 'cancelled';
  if (this.paymentStatus === 'paid') this.paymentStatus = 'refunded';
  await this.save({ session });
};

// ---------- Người mua ----------

// Đặt hàng từ giỏ: tách đơn theo shop, trừ tồn kho, xóa giỏ — tất cả trong 1 transaction.
// Trả về paymentGroup của các đơn vừa tạo.
orderSchema.statics.createFromCart = async function (buyerId, { fullName, phone, address, note, paymentMethod }) {
  const Cart = mongoose.model('Cart');
  const Product = mongoose.model('Product');
  const paymentGroup = crypto.randomUUID();

  await runInTransaction(async (session) => {
    const cart = await Cart.findOne({ user: buyerId }).session(session);
    if (!cart || !cart.items.length) throw new BusinessError('Giỏ hàng đang trống.');

    const products = await Product.find({ _id: { $in: cart.items.map((i) => i.product) } }).session(session);
    const byId = new Map(products.map((p) => [String(p._id), p]));
    const orders = new Map(); // shopId -> dữ liệu đơn

    for (const item of cart.items) {
      const p = byId.get(String(item.product));
      if (!p || !(await Product.decreaseStock(p._id, item.quantity, session))) {
        throw new BusinessError(`Sản phẩm "${p ? p.name : 'đã bị xóa'}" không đủ hàng. Vui lòng cập nhật giỏ hàng.`);
      }
      const key = String(p.shop);
      if (!orders.has(key)) {
        orders.set(key, {
          buyer: buyerId,
          shop: p.shop,
          paymentGroup,
          items: [],
          totalAmount: 0,
          shippingAddress: { fullName, phone, address },
          note,
          paymentMethod,
        });
      }
      const order = orders.get(key);
      order.items.push({ product: p._id, name: p.name, price: p.price, image: p.images[0] || '', quantity: item.quantity });
      order.totalAmount += p.price * item.quantity;
    }

    await this.create([...orders.values()], { session, ordered: true });
    cart.items = [];
    await cart.save({ session });
  });

  return paymentGroup;
};

// Các đơn online chưa thanh toán trong một nhóm checkout của người mua
orderSchema.statics.findPayableGroup = function (buyerId, paymentGroup) {
  return this.find({
    buyer: buyerId,
    paymentGroup: String(paymentGroup),
    paymentMethod: 'online_mock',
    paymentStatus: 'unpaid',
    status: { $ne: 'cancelled' },
  }).populate('shop', 'name');
};

// Thanh toán giả lập cho cả nhóm đơn
orderSchema.statics.payGroup = async function (buyerId, paymentGroup) {
  const orders = await this.findPayableGroup(buyerId, paymentGroup);
  if (!orders.length) throw new BusinessError('Không có đơn hàng nào cần thanh toán.');
  await this.updateMany({ _id: { $in: orders.map((o) => o._id) } }, { paymentStatus: 'paid' });
  return orders.length;
};

// Người mua hủy đơn: chỉ khi đang chờ xác nhận và chưa thanh toán
orderSchema.statics.cancelByBuyer = async function (orderId, buyerId) {
  if (!mongoose.isValidObjectId(orderId)) throw new BusinessError('Không tìm thấy đơn hàng.');
  await runInTransaction(async (session) => {
    const order = await this.findOne({ _id: orderId, buyer: buyerId }).session(session);
    if (!order) throw new BusinessError('Không tìm thấy đơn hàng.');
    if (!order.canBuyerCancel) {
      throw new BusinessError('Chỉ có thể hủy đơn đang chờ xác nhận và chưa thanh toán.');
    }
    await order.cancel(session);
  });
};

// ---------- Chủ shop ----------

// Chuyển trạng thái tuần tự; hủy thì hoàn tồn kho; COD giao xong thì tính là đã thanh toán
orderSchema.statics.updateStatusBySeller = async function (orderId, shopId, status) {
  if (!mongoose.isValidObjectId(orderId)) throw new BusinessError('Không tìm thấy đơn hàng.');
  await runInTransaction(async (session) => {
    const order = await this.findOne({ _id: orderId, shop: shopId }).session(session);
    if (!order) throw new BusinessError('Không tìm thấy đơn hàng.');
    if (!this.isValidStatus(status) || !order.canTransitionTo(status)) {
      throw new BusinessError('Không thể chuyển sang trạng thái này.');
    }
    if (status === 'cancelled') return order.cancel(session);
    order.status = status;
    if (status === 'delivered' && order.paymentMethod === 'cod') order.paymentStatus = 'paid';
    await order.save({ session });
  });
};

// Thống kê cho trang tổng quan của shop
orderSchema.statics.statsForShop = async function (shopId) {
  const [statusCounts, revenue, recentOrders] = await Promise.all([
    this.aggregate([{ $match: { shop: shopId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    this.aggregate([
      { $match: { shop: shopId, status: 'delivered' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]),
    this.find({ shop: shopId }).sort('-createdAt').limit(5).populate('buyer', 'name'),
  ]);
  return {
    counts: Object.fromEntries(statusCounts.map((s) => [s._id, s.count])),
    revenue: revenue[0] ? revenue[0].total : 0,
    recentOrders,
  };
};

module.exports = mongoose.model('Order', orderSchema);
