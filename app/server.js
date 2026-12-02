const { port, serverName } = require('./src/config/env');
const { connectDB } = require('./src/config/db');
const createApp = require('./src/app');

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
