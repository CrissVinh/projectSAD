const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const { mongoUri, sessionSecret, nodeEnv } = require('./env');

// Session lưu trong MongoDB -> cả 5 web server dùng chung, request vào server nào cũng giữ đăng nhập.
module.exports = function createSession() {
  return session({
    name: 't7shop.sid',
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: mongoUri,
      collectionName: 'sessions',
      ttl: 7 * 24 * 60 * 60,
    }),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false, // chưa có HTTPS
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  });
};
