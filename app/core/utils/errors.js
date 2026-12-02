// Lỗi nghiệp vụ do Model ném ra. Controller bắt lỗi này và hiển thị message cho người dùng
// (khác với lỗi hệ thống, vốn đi tới errorHandler và trả về trang 500).
class BusinessError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BusinessError';
  }
}

module.exports = { BusinessError };
