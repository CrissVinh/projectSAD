require('dotenv').config();
const path = require('path');

const vietqr = {
  bank: (process.env.VIETQR_BANK || '').trim(),
  accountNo: (process.env.VIETQR_ACCOUNT_NO || '').replace(/\s+/g, ''),
  accountName: (process.env.VIETQR_ACCOUNT_NAME || '').trim(),
  codePrefix: (process.env.PAYMENT_CODE_PREFIX || 'T7').trim().toUpperCase(),
};
// Chỉ bật VietQR khi đã khai báo tài khoản nhận tiền
vietqr.enabled = Boolean(vietqr.bank && vietqr.accountNo);

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/t7shop',
  sessionSecret: process.env.SESSION_SECRET || 'dev_secret_change_me',
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads')),
  serverName: process.env.SERVER_NAME || require('os').hostname(),
  // Chuyển khoản ngân hàng VietQR + SePay (các biến nằm trong .env.secret, không commit)
  vietqr,
  sepay: {
    apiUrl: 'https://my.sepay.vn/userapi',
    apiToken: (process.env.SEPAY_API_TOKEN || '').trim(),
    webhookKey: (process.env.SEPAY_WEBHOOK_KEY || '').trim(),
  },
};
