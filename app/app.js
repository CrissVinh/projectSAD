const path = require('path');
const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const flash = require('connect-flash');

const { uploadDir, serverName } = require('./core/config/env');
const createSession = require('./core/config/session');
const { loadUser } = require('./core/middlewares/auth');
const { setLocals } = require('./core/middlewares/locals');
const { notFound, errorHandler } = require('./core/middlewares/errorHandler');
const routes = require('./routes');
const { health } = require('./controllers/buyer/homeController');

module.exports = function createApp() {
  const app = express();

  app.set('trust proxy', 1); // chạy sau Nginx
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.use(expressLayouts);
  app.set('layout', '_layouts/main');

  // Cho biết server nào xử lý request (demo cân bằng tải)
  app.use((req, res, next) => {
    res.set('X-Served-By', serverName);
    next();
  });

  // Healthcheck đặt trước session: Docker gọi mỗi 10 giây trên cả 5 server, không cần session
  app.get('/health', health);

  app.use(express.static(path.join(__dirname, 'public')));
  app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules', 'bootstrap', 'dist')));
  app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, 'node_modules', 'bootstrap-icons', 'font')));
  app.use('/uploads', express.static(uploadDir));

  app.use(express.urlencoded({ extended: true }));
  app.use(createSession());
  app.use(flash());
  app.use(loadUser);
  app.use(setLocals);

  app.use(routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
};
