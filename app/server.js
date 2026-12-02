const { port, serverName } = require('./core/config/env');
const { connectDB } = require('./core/config/db');
const createApp = require('./app');

(async () => {
  try {
    await connectDB();
    const app = createApp();
    app.listen(port, () => console.log(`[${serverName}] T7shop đang chạy tại cổng ${port}`));
  } catch (err) {
    console.error('Không thể khởi động server:', err);
    process.exit(1);
  }
})();
