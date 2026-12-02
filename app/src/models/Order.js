const mongoose = require('mongoose');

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
orderSchema.set('toObject', { virtuals: true });
orderSchema.set('toJSON', { virtuals: true });

orderSchema.methods.canTransitionTo = function (status) {
  return (NEXT_STATUS[this.status] || []).includes(status);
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

orderSchema.statics.NEXT_STATUS = NEXT_STATUS;
// Dùng Object.hasOwn để "?status=constructor" (thuộc tính prototype) không bị coi là hợp lệ
orderSchema.statics.isValidStatus = (s) => typeof s === 'string' && Object.hasOwn(NEXT_STATUS, s);

module.exports = mongoose.model('Order', orderSchema);
