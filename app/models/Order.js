const crypto = require('crypto');
const mongoose = require('mongoose');
const { BusinessError } = require('../core/utils/errors');
const { runInTransaction } = require('../core/utils/transaction');
const sepay = require('../core/services/sepay');
require('./BankTransaction');
const { vietqr } = require('../core/config/env');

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
    paymentMethod: { type: String, enum: ['cod', 'vietqr'], required: true },
    // refund_pending: đơn chuyển khoản đã bị hủy, chờ admin chuyển trả tiền rồi xác nhận
    paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refund_pending', 'refunded'], default: 'unpaid' },
    // Mã thanh toán ghi trong nội dung chuyển khoản (các đơn cùng paymentGroup dùng chung 1 mã)
    paymentCode: { type: String, index: true },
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
  return this.paymentMethod === 'vietqr' && this.paymentStatus === 'unpaid' && this.status !== 'cancelled';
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

// Hủy đơn, hoàn lại tồn kho; đơn đã chuyển khoản thì chuyển sang "chờ hoàn tiền" (gọi bên trong transaction)
orderSchema.methods.cancel = async function (session) {
  const Product = mongoose.model('Product');
  for (const item of this.items) {
    if (item.product) await Product.increaseStock(item.product, item.quantity, session);
  }
  this.status = 'cancelled';
  if (this.paymentStatus === 'paid') this.paymentStatus = 'refund_pending';
  await this.save({ session });
};

// ---------- Người mua ----------

// Đặt hàng từ giỏ: tách đơn theo shop, trừ tồn kho, xóa giỏ — tất cả trong 1 transaction.
// Trả về paymentGroup của các đơn vừa tạo.
orderSchema.statics.createFromCart = async function (buyerId, { fullName, phone, address, note, paymentMethod }) {
  const Cart = mongoose.model('Cart');
  const Product = mongoose.model('Product');
  const paymentGroup = crypto.randomUUID();
  if (paymentMethod === 'vietqr' && !vietqr.enabled) throw new BusinessError('Chuyển khoản VietQR chưa được cấu hình.');
  const paymentCode = paymentMethod === 'vietqr' ? await this.newPaymentCode() : undefined;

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
          paymentCode,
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
    paymentMethod: 'vietqr',
    paymentStatus: 'unpaid',
    status: { $ne: 'cancelled' },
  }).populate('shop', 'name');
};

// Mã thanh toán mới: tiền tố + 8 chữ số, không trùng đơn nào
orderSchema.statics.newPaymentCode = async function () {
  for (;;) {
    const code = vietqr.codePrefix + String(crypto.randomInt(0, 1e8)).padStart(8, '0');
    if (!(await this.exists({ paymentCode: code }))) return code;
  }
};

// Thông tin để hiện trang chuyển khoản cho 1 nhóm đơn của người mua
orderSchema.statics.bankTransferInfo = async function (buyerId, paymentGroup) {
  const orders = await this.findPayableGroup(buyerId, paymentGroup);
  if (!orders.length) return null;
  const BankTransaction = mongoose.model('BankTransaction');
  const total = orders.reduce((s, o) => s + o.totalAmount, 0);
  const paymentCode = orders[0].paymentCode;
  const received = await BankTransaction.totalReceived(paymentCode);
  const remaining = Math.max(0, total - received);
  return {
    orders,
    total,
    received,
    remaining,
    paymentCode,
    bank: vietqr.bank,
    accountNo: vietqr.accountNo,
    accountName: vietqr.accountName,
    qrUrl: sepay.qrImageUrl({ amount: remaining || total, content: paymentCode }),
    autoCheck: sepay.canPoll(),
  };
};

// Đã nhận đủ tiền cho mã thanh toán thì đánh dấu các đơn còn hiệu lực là đã thanh toán
orderSchema.statics.applyBankPayment = async function (paymentCode) {
  if (!paymentCode) return;
  const BankTransaction = mongoose.model('BankTransaction');
  const orders = await this.find({ paymentCode, paymentMethod: 'vietqr' });
  const active = orders.filter((o) => o.status !== 'cancelled');
  if (!active.some((o) => o.paymentStatus === 'unpaid')) return;
  const expected = active.reduce((s, o) => s + o.totalAmount, 0);
  if ((await BankTransaction.totalReceived(paymentCode)) < expected) return; // chuyển thiếu: chờ chuyển thêm
  await this.updateMany(
    { paymentCode, paymentMethod: 'vietqr', paymentStatus: 'unpaid', status: { $ne: 'cancelled' } },
    { paymentStatus: 'paid' }
  );
};

// Trang chuyển khoản hỏi định kỳ: tra cứu SePay (nếu có API token) rồi trả trạng thái nhóm đơn
orderSchema.statics.checkBankPayment = async function (buyerId, paymentGroup) {
  const orders = await this.find({ buyer: buyerId, paymentGroup: String(paymentGroup), paymentMethod: 'vietqr' });
  if (!orders.length) throw new BusinessError('Không tìm thấy đơn hàng.');
  const BankTransaction = mongoose.model('BankTransaction');
  try {
    const codes = await BankTransaction.syncFromSePay();
    for (const code of codes) await this.applyBankPayment(code);
  } catch (err) {
    if (!(err instanceof sepay.SePayError)) throw err;
    console.warn('[sepay]', err.message);
  }
  const paymentCode = orders[0].paymentCode;
  await this.applyBankPayment(paymentCode);
  const fresh = await this.find({ _id: { $in: orders.map((o) => o._id) } });
  const active = fresh.filter((o) => o.status !== 'cancelled');
  return {
    paid: active.length > 0 && active.every((o) => o.paymentStatus === 'paid'),
    received: await BankTransaction.totalReceived(paymentCode),
    total: active.reduce((s, o) => s + o.totalAmount, 0),
  };
};

// SePay gọi webhook khi có giao dịch: kiểm tra API Key, lưu giao dịch tiền vào, cập nhật đơn
orderSchema.statics.handleSePayWebhook = async function (authHeader, body) {
  if (!sepay.verifyWebhookAuth(authHeader)) throw new BusinessError('Sai API Key webhook.');
  if (!body || body.transferType !== 'in') return;
  const paymentCode = await mongoose.model('BankTransaction').record(sepay.fromWebhook(body));
  await this.applyBankPayment(paymentCode);
};

// Admin: các đơn đã hủy đang chờ chuyển trả tiền
orderSchema.statics.listRefundPending = function () {
  return this.find({ paymentStatus: 'refund_pending' }).sort('updatedAt').populate('buyer', 'name email phone').populate('shop', 'name');
};

// Admin xác nhận đã chuyển trả tiền cho người mua
orderSchema.statics.markRefunded = async function (orderId) {
  if (!mongoose.isValidObjectId(orderId)) throw new BusinessError('Không tìm thấy đơn hàng.');
  const r = await this.updateOne({ _id: orderId, paymentStatus: 'refund_pending' }, { paymentStatus: 'refunded' });
  if (!r.modifiedCount) throw new BusinessError('Đơn này không ở trạng thái chờ hoàn tiền.');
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

// Chuyển trạng thái tuần tự; hủy thì hoàn tồn kho (đơn đã chuyển khoản thành "chờ hoàn tiền");
// COD giao xong thì tính là đã thanh toán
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
