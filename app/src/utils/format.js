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

const PAYMENT_METHOD = { cod: 'Thanh toán khi nhận hàng (COD)', online_mock: 'Thanh toán online (giả lập)' };
const PAYMENT_STATUS = { unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán' };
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

module.exports = { formatVND, formatDate, ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, ROLE_LABEL, escapeRegex, slugify };
