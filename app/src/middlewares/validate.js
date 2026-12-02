const { validationResult } = require('express-validator');

// Trả về mảng thông báo lỗi (rỗng nếu hợp lệ)
function getErrors(req) {
  const result = validationResult(req);
  return result.isEmpty() ? [] : [...new Set(result.array().map((e) => e.msg))];
}

module.exports = { getErrors };
