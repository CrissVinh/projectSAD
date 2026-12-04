// Kết nối cổng thanh toán MoMo (API v2, ví MoMo quét QR — requestType "captureWallet").
// Chỉ lo phần giao tiếp: ký HMAC-SHA256, gọi API, kiểm tra chữ ký. Quy tắc nghiệp vụ nằm trong models/Order.js.
// Tài liệu: https://developers.momo.vn/v3/docs/payment/api/wallet/onetime
const crypto = require('crypto');
const { momo: cfg } = require('../config/env');

const TIMEOUT_MS = 15000;

// MoMo nhận số tiền từ 1.000đ đến 50.000.000đ cho mỗi giao dịch
const MIN_AMOUNT = 1000;
const MAX_AMOUNT = 50000000;

class MomoError extends Error {
  constructor(message, resultCode) {
    super(message);
    this.name = 'MomoError';
    this.resultCode = resultCode;
  }
}

// Chuỗi ký: các trường xếp theo đúng thứ tự MoMo quy định, dạng key=value nối bằng &
function sign(fields) {
  const raw = Object.entries(fields).map(([k, v]) => `${k}=${v ?? ''}`).join('&');
  return crypto.createHmac('sha256', cfg.secretKey).update(raw).digest('hex');
}

async function call(path, body) {
  let res;
  try {
    res = await fetch(cfg.endpoint + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new MomoError('Không kết nối được tới MoMo. Vui lòng thử lại sau.');
  }
  const data = await res.json().catch(() => ({}));
  if (typeof data.resultCode !== 'number') throw new MomoError('MoMo trả về phản hồi không hợp lệ.');
  return data;
}

// Mã giao dịch gửi MoMo: chỉ chữ, số và "-", tối đa 50 ký tự, không được trùng
function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`.slice(0, 50);
}

// Tạo giao dịch, trả về { payUrl } để chuyển người mua sang trang thanh toán của MoMo
async function createPayment({ orderId, amount, orderInfo }) {
  const requestId = orderId;
  const redirectUrl = `${cfg.publicUrl}/payment/momo/return`;
  const ipnUrl = `${cfg.publicUrl}/payment/momo/ipn`;
  const requestType = 'captureWallet';
  const extraData = '';
  const signature = sign({
    accessKey: cfg.accessKey, amount, extraData, ipnUrl, orderId, orderInfo,
    partnerCode: cfg.partnerCode, redirectUrl, requestId, requestType,
  });
  const data = await call('/v2/gateway/api/create', {
    partnerCode: cfg.partnerCode, requestId, amount, orderId, orderInfo,
    redirectUrl, ipnUrl, requestType, extraData, lang: 'vi', signature,
  });
  if (data.resultCode !== 0 || !data.payUrl) throw new MomoError(data.message || 'MoMo từ chối tạo giao dịch.', data.resultCode);

  // Chỉ chuyển hướng tới đúng domain của MoMo
  const url = new URL(data.payUrl);
  if (url.origin !== new URL(cfg.endpoint).origin) throw new MomoError('Địa chỉ thanh toán MoMo không hợp lệ.');
  return { payUrl: data.payUrl };
}

// Tra cứu trạng thái giao dịch trực tiếp từ MoMo (nguồn tin cậy, không dựa vào tham số trên URL)
// resultCode 0 = đã thanh toán; 1000 = đang chờ người dùng xác nhận
async function queryPayment(orderId) {
  const requestId = newId('q');
  const signature = sign({ accessKey: cfg.accessKey, orderId, partnerCode: cfg.partnerCode, requestId });
  return call('/v2/gateway/api/query', { partnerCode: cfg.partnerCode, requestId, orderId, lang: 'vi', signature });
}

// Hoàn tiền (toàn bộ hoặc một phần) cho giao dịch transId. Trả về transId của lần hoàn tiền.
async function refund({ transId, amount, description }) {
  const orderId = newId('rf');
  const requestId = orderId;
  const signature = sign({
    accessKey: cfg.accessKey, amount, description, orderId,
    partnerCode: cfg.partnerCode, requestId, transId,
  });
  const data = await call('/v2/gateway/api/refund', {
    partnerCode: cfg.partnerCode, orderId, requestId, amount, transId, lang: 'vi', description, signature,
  });
  if (data.resultCode !== 0) throw new MomoError(data.message || 'MoMo từ chối hoàn tiền.', data.resultCode);
  return String(data.transId);
}

// Kiểm tra chữ ký của thông báo IPN (MoMo gọi về server) hoặc tham số redirect
function verifyResultSignature(p) {
  if (!p || typeof p.signature !== 'string') return false;
  const expected = sign({
    accessKey: cfg.accessKey, amount: p.amount, extraData: p.extraData, message: p.message,
    orderId: p.orderId, orderInfo: p.orderInfo, orderType: p.orderType, partnerCode: p.partnerCode,
    payType: p.payType, requestId: p.requestId, responseTime: p.responseTime, resultCode: p.resultCode,
    transId: p.transId,
  });
  const a = Buffer.from(expected);
  const b = Buffer.from(p.signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { MIN_AMOUNT, MAX_AMOUNT, MomoError, newId, createPayment, queryPayment, refund, verifyResultSignature };
