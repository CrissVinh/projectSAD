const formatVND = (n) => `${Number(n || 0).toLocaleString('vi-VN')} ₫`;

const formatDate = (d) =>
  new Date(d).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false });

const ORDER_STATUS = {
  pending: { label: 'Chờ xác nhận', color: 'warning' },
  confirmed: { label: 'Đã xác nhận', color: 'info' },
  shipping: { label: 'Đang giao', color: 'primary' },
  delivered: { label: 'Đã giao', color: 'success' },
  cancelled: { label: 'Đã hủy', color: 'secondary' },
};

const PAYMENT_METHOD = { cod: 'Thanh toán khi nhận hàng (COD)', vietqr: 'Chuyển khoản ngân hàng (VietQR)' };
const PAYMENT_STATUS = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', refund_pending: 'Chờ hoàn tiền', refunded: 'Đã hoàn tiền' };
const ROLE_LABEL = { buyer: 'Người mua', seller: 'Chủ shop', admin: 'Admin' };

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const slugify = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// Chỉ chấp nhận đường dẫn nội bộ dạng "/..." (chặn "//evil.com" và "/\evil.com")
const isSafePath = (p) => typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && !p.startsWith('/\\');

// Quay lại trang trước theo Referer nhưng chỉ lấy phần path nội bộ, không bao giờ redirect ra domain khác
function backTo(req, fallback = '/') {
  const ref = req.get('Referer');
  if (!ref) return fallback;
  try {
    const url = new URL(ref);
    // So hostname (không so cổng: Nginx chuyển Host không kèm cổng 8088)
    if (url.hostname !== req.hostname) return fallback;
    const target = url.pathname + url.search;
    return isSafePath(target) ? target : fallback;
  } catch {
    return fallback;
  }
}

module.exports = { isSafePath, backTo, formatVND, formatDate, ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, ROLE_LABEL, escapeRegex, slugify };
