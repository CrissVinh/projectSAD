const mongoose = require('mongoose');
const sepay = require('../core/services/sepay');
const { vietqr } = require('../core/config/env');

// Giao dịch tiền VÀO tài khoản nhận tiền, do SePay báo về (webhook) hoặc T7shop tự tra cứu (API).
// sepayId unique: SePay gửi lại hay tra cứu nhiều lần cũng chỉ lưu 1 bản.
const bankTransactionSchema = new mongoose.Schema(
  {
    sepayId: { type: Number, required: true, unique: true },
    amount: { type: Number, required: true, min: 0 },
    content: { type: String, default: '' },
    referenceCode: { type: String, default: '' },
    transactionDate: { type: String, default: '' },
    paymentCode: { type: String, default: null, index: true }, // mã thanh toán T7xxxxxxxx tìm thấy trong nội dung
  },
  { timestamps: true }
);

const SYNC_INTERVAL_MS = 5000;

// Tìm mã thanh toán (tiền tố + 8 chữ số) trong mã SePay nhận diện hoặc nội dung chuyển khoản
bankTransactionSchema.statics.extractPaymentCode = function (...texts) {
  const rx = new RegExp(`${vietqr.codePrefix}\\s?(\\d{8})`, 'i');
  for (const t of texts) {
    const m = rx.exec(String(t || ''));
    if (m) return vietqr.codePrefix + m[1];
  }
  return null;
};

// Lưu 1 giao dịch (bỏ qua nếu đã có). Trả về mã thanh toán của giao dịch, hoặc null.
bankTransactionSchema.statics.record = async function (tx) {
  if (!tx.sepayId || !(tx.amount > 0)) return null;
  const paymentCode = this.extractPaymentCode(tx.code, tx.content);
  await this.updateOne(
    { sepayId: tx.sepayId },
    {
      $setOnInsert: {
        amount: tx.amount,
        content: tx.content.slice(0, 500),
        referenceCode: tx.referenceCode,
        transactionDate: tx.transactionDate,
        paymentCode,
      },
    },
    { upsert: true }
  );
  return paymentCode;
};

bankTransactionSchema.statics.totalReceived = async function (paymentCode) {
  const [r] = await this.aggregate([{ $match: { paymentCode } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  return r ? r.total : 0;
};

// Tra cứu giao dịch mới từ SePay. Cả 5 web server và mọi người mua đang chờ dùng chung 1 lượt tra cứu
// mỗi 5 giây (khóa lưu trong MongoDB, không giữ trạng thái trong bộ nhớ server) để không vượt giới hạn API.
// Trả về danh sách mã thanh toán vừa có giao dịch mới.
bankTransactionSchema.statics.syncFromSePay = async function () {
  if (!sepay.canPoll()) return [];
  const states = mongoose.connection.collection('sync_states');
  const now = new Date();
  let state;
  try {
    state = await states.findOneAndUpdate(
      { _id: 'sepay', lastRunAt: { $lt: new Date(now - SYNC_INTERVAL_MS) } },
      { $set: { lastRunAt: now } },
      { upsert: true, returnDocument: 'before' }
    );
  } catch (err) {
    if (err.code === 11000) return []; // server khác vừa tra cứu xong
    throw err;
  }

  const txs = await sepay.listIncomingTransactions({ sinceId: state && state.lastId });
  const codes = new Set();
  for (const tx of txs) {
    const code = await this.record(tx);
    if (code) codes.add(code);
  }
  const maxId = Math.max(0, ...txs.map((t) => t.sepayId));
  if (maxId) await states.updateOne({ _id: 'sepay', $or: [{ lastId: { $lt: maxId } }, { lastId: { $exists: false } }] }, { $set: { lastId: maxId } });
  return [...codes];
};

module.exports = mongoose.model('BankTransaction', bankTransactionSchema);
