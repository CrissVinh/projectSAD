require('dotenv').config();
const path = require('path');

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/t7shop',
  sessionSecret: process.env.SESSION_SECRET || 'dev_secret_change_me',
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads')),
  serverName: process.env.SERVER_NAME || require('os').hostname(),
};
