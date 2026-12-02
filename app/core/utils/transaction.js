const mongoose = require('mongoose');

// Chạy fn(session) trong một MongoDB transaction và trả về kết quả của fn.
// Yêu cầu MongoDB chạy dạng replica set (rs0).
async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { runInTransaction };
