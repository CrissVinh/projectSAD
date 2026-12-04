const crypto = require('crypto');
const mongoose = require('mongoose');
const { BusinessError } = require('../core/utils/errors');
const { runInTransaction } = require('../core/utils/transaction');
const momo = require('../core/services/momo');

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
    paymentMethod: { type: String, enum: ['cod', 'momo'], required: true },
    paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refunded'], default: 'unpaid' },
    // Thông tin giao dịch MoMo (các đơn cùng paymentGroup dùng chung 1 giao dịch)
    momo: {
      orderId: { type: String, index: true }, // mã giao dịch gửi MoMo (lần thanh toán gần nhất)
      transId: String, // mã giao dịch MoMo trả về khi thanh toán thành công
      refundTransId: String, // mã giao dịch hoàn tiền
    },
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
  return this.paymentMethod === 'momo' && this.paymentStatus === 'unpaid' && this.status !== 'cancelled';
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
    paymentMethod: 'momo',
    paymentStatus: 'unpaid',
    status: { $ne: 'cancelled' },
  }).populate('shop', 'name');
};

// Hoàn tiền MoMo cho 1 đơn đã thanh toán (gọi NGOÀI transaction vì là request ra ngoài)
async function refundMomo(order) {
  try {
    return await momo.refund({
      transId: order.momo.transId,
      amount: order.totalAmount,
      description: `Hoan tien don ${order.code}`,
    });
  } catch (err) {
    if (err instanceof momo.MomoError) throw new BusinessError(`Hoàn tiền MoMo thất bại: ${err.message}`);
    throw err;
  }
}

// Bắt đầu thanh toán MoMo cho cả nhóm đơn: tạo 1 giao dịch, trả về payUrl để chuyển người mua sang MoMo
orderSchema.statics.startMomoPayment = async function (buyerId, paymentGroup) {
  const orders = await this.findPayableGroup(buyerId, paymentGroup);
  if (!orders.length) throw new BusinessError('Không có đơn hàng nào cần thanh toán.');
  const amount = orders.reduce((s, o) => s + o.totalAmount, 0);
  if (amount < momo.MIN_AMOUNT || amount > momo.MAX_AMOUNT) {
    throw new BusinessError('MoMo chỉ nhận thanh toán từ 1.000 ₫ đến 50.000.000 ₫ mỗi lần.');
  }

  const momoOrderId = momo.newId('T7');
  try {
    const { payUrl } = await momo.createPayment({
      orderId: momoOrderId,
      amount,
      orderInfo: `Thanh toan ${orders.length} don hang T7shop: ${orders.map((o) => o.code).join(', ')}`,
    });
    await this.updateMany({ _id: { $in: orders.map((o) => o._id) } }, { 'momo.orderId': momoOrderId });
    return payUrl;
  } catch (err) {
    if (err instanceof momo.MomoError) throw new BusinessError(err.message);
    throw err;
  }
};

// Xác nhận kết quả thanh toán MoMo (gọi khi người mua quay về hoặc khi MoMo gửi IPN).
// Luôn hỏi lại MoMo, không tin tham số trên URL. Trả về { paid: true } khi đã thanh toán.
orderSchema.statics.confirmMomoPayment = async function (momoOrderId) {
  if (typeof momoOrderId !== 'string' || !momoOrderId) throw new BusinessError('Không tìm thấy giao dịch.');
  const orders = await this.find({ 'momo.orderId': momoOrderId, paymentMethod: 'momo' });
  if (!orders.length) throw new BusinessError('Không tìm thấy giao dịch.');
  if (orders.every((o) => o.paymentStatus !== 'unpaid')) return { paid: true, orders };

  let result;
  try {
    result = await momo.queryPayment(momoOrderId);
  } catch (err) {
    if (err instanceof momo.MomoError) throw new BusinessError(err.message);
    throw err;
  }
  if (result.resultCode !== 0) return { paid: false, message: result.message, orders };

  const expected = orders.reduce((s, o) => s + o.totalAmount, 0);
  if (Number(result.amount) !== expected) throw new BusinessError('Số tiền giao dịch MoMo không khớp với đơn hàng.');

  const transId = String(result.transId);
  // Cập nhật có điều kiện để IPN và trang quay về chạy cùng lúc cũng không xử lý 2 lần
  await this.updateMany(
    { 'momo.orderId': momoOrderId, paymentStatus: 'unpaid' },
    { paymentStatus: 'paid', 'momo.transId': transId }
  );

  // Đơn bị hủy trong lúc người mua đang ở trang MoMo: tiền đã trừ nên hoàn lại ngay
  for (const o of orders.filter((x) => x.status === 'cancelled')) {
    const fresh = await this.findById(o._id);
    if (fresh.paymentStatus !== 'paid') continue;
    const refundTransId = await refundMomo(fresh);
    await this.updateOne({ _id: o._id, paymentStatus: 'paid' }, { paymentStatus: 'refunded', 'momo.refundTransId': refundTransId });
  }
  return { paid: true, orders };
};

// MoMo gọi IPN về server: kiểm tra chữ ký rồi xác nhận lại bằng API tra cứu
orderSchema.statics.handleMomoIpn = async function (body) {
  if (!momo.verifyResultSignature(body)) throw new BusinessError('Chữ ký MoMo không hợp lệ.');
  return this.confirmMomoPayment(body.orderId);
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

// Chuyển trạng thái tuần tự; hủy thì hoàn tồn kho; COD giao xong thì tính là đã thanh toán.
// Hủy đơn đã thanh toán MoMo: gọi MoMo hoàn tiền trước, thành công mới hủy đơn.
orderSchema.statics.updateStatusBySeller = async function (orderId, shopId, status) {
  if (!mongoose.isValidObjectId(orderId)) throw new BusinessError('Không tìm thấy đơn hàng.');

  let refundTransId = null;
  if (status === 'cancelled') {
    const order = await this.findOne({ _id: orderId, shop: shopId });
    if (order && order.canTransitionTo('cancelled') && order.paymentStatus === 'paid' && order.paymentMethod === 'momo') {
      refundTransId = await refundMomo(order);
    }
  }

  await runInTransaction(async (session) => {
    const order = await this.findOne({ _id: orderId, shop: shopId }).session(session);
    if (!order) throw new BusinessError('Không tìm thấy đơn hàng.');
    if (!this.isValidStatus(status) || !order.canTransitionTo(status)) {
      throw new BusinessError('Không thể chuyển sang trạng thái này.');
    }
    if (status === 'cancelled') {
      if (refundTransId) order.momo.refundTransId = refundTransId;
      return order.cancel(session);
    }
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
