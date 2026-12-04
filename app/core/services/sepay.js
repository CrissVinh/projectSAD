// Kết nối SePay (đọc giao dịch ngân hàng) và tạo ảnh VietQR.
// Chỉ lo phần giao tiếp: gọi API, kiểm tra khóa webhook, chuẩn hóa dữ liệu. Quy tắc nghiệp vụ nằm trong models/.
// Tài liệu: https://docs.sepay.vn/api-giao-dich.html, https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook
const crypto = require('crypto');
const { vietqr, sepay } = require('../config/env');

const TIMEOUT_MS = 10000;

class SePayError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SePayError';
  }
}

// Ảnh mã VietQR (dịch vụ của SePay): người mua quét bằng app ngân hàng bất kỳ, số tiền và nội dung điền sẵn
function qrImageUrl({ amount, content }) {
  const params = new URLSearchParams({
    acc: vietqr.accountNo,
    bank: vietqr.bank,
    amount: String(amount),
    des: content,
    template: 'compact',
  });
  return `https://vietqr.app/img?${params}`;
}

// Chuẩn hóa 1 giao dịch (API trả snake_case + số dạng chuỗi, webhook trả camelCase + số nguyên)
function fromApi(t) {
  return {
    sepayId: Number(t.id),
    amount: Math.round(Number(t.amount_in) || 0),
    content: String(t.transaction_content || ''),
    code: t.code ? String(t.code) : '',
    referenceCode: String(t.reference_number || ''),
    transactionDate: String(t.transaction_date || ''),
  };
}

function fromWebhook(b) {
  return {
    sepayId: Number(b.id),
    amount: b.transferType === 'in' ? Math.round(Number(b.transferAmount) || 0) : 0,
    content: String(b.content || ''),
    code: b.code ? String(b.code) : '',
    referenceCode: String(b.referenceCode || ''),
    transactionDate: String(b.transactionDate || ''),
  };
}

// Lấy các giao dịch tiền VÀO gần đây của tài khoản nhận tiền (từ sinceId trở đi nếu có)
async function listIncomingTransactions({ sinceId } = {}) {
  if (!sepay.apiToken) throw new SePayError('Chưa cấu hình SEPAY_API_TOKEN.');
  const params = new URLSearchParams({ account_number: vietqr.accountNo, limit: '100' });
  if (sinceId) params.set('since_id', String(sinceId));

  let res;
  try {
    res = await fetch(`${sepay.apiUrl}/transactions/list?${params}`, {
      headers: { Authorization: `Bearer ${sepay.apiToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new SePayError('Không kết nối được tới SePay.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(data.transactions)) {
    throw new SePayError(`SePay trả lỗi (HTTP ${res.status}): ${JSON.stringify(data.error || data.messages || '')}`);
  }
  return data.transactions.map(fromApi).filter((t) => t.sepayId && t.amount > 0);
}

// Webhook dùng kiểu xác thực "API Key": header  Authorization: Apikey <SEPAY_WEBHOOK_KEY>
function verifyWebhookAuth(header) {
  if (!sepay.webhookKey || typeof header !== 'string') return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Apikey ${sepay.webhookKey}`);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  SePayError,
  qrImageUrl,
  fromWebhook,
  listIncomingTransactions,
  verifyWebhookAuth,
  canPoll: () => Boolean(sepay.apiToken && vietqr.accountNo),
};
