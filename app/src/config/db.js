const mongoose = require('mongoose');
const { mongoUri } = require('./env');

// Kết nối tới replica set. Driver tự phát hiện primary mới khi xảy ra failover.
async function connectDB() {
  mongoose.connection.on('connected', () => console.log('[db] connected'));
  mongoose.connection.on('disconnected', () => console.warn('[db] disconnected'));
  mongoose.connection.on('error', (err) => console.error('[db] error:', err.message));

  await mongoose.connect(mongoUri, {
    readPreference: 'primary',
    serverSelectionTimeoutMS: 15000,
  });
  return mongoose.connection;
}

module.exports = { connectDB };
