require('dotenv').config();
const path = require('path');

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/t7shop',
  sessionSecret: process.env.SESSION_SECRET || 'dev_secret_change_me',
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads')),
  serverName: process.env.SERVER_NAME || require('os').hostname(),
  // Cổng MoMo. Mặc định là môi trường test với bộ key test công khai trong tài liệu của MoMo.
  momo: {
    endpoint: process.env.MOMO_ENDPOINT || 'https://test-payment.momo.vn',
    partnerCode: process.env.MOMO_PARTNER_CODE || 'MOMO',
    accessKey: process.env.MOMO_ACCESS_KEY || 'F8BBA842ECF85',
    secretKey: process.env.MOMO_SECRET_KEY || 'K951B6PE1waDMi640xX08PD3vg6EkVlz',
    // Địa chỉ trình duyệt dùng để mở T7shop: MoMo chuyển người mua về <publicUrl>/payment/momo/return
    publicUrl: (process.env.PUBLIC_URL || 'http://localhost:8088').replace(/\/+$/, ''),
  },
};
