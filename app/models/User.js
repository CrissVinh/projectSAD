const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { BusinessError } = require('../core/utils/errors');
const { runInTransaction } = require('../core/utils/transaction');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['buyer', 'seller', 'admin'], default: 'buyer' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    isLocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.methods.checkPassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.statics.hashPassword = function (password) {
  return bcrypt.hash(password, 10);
};

// Đăng ký tài khoản; chủ shop được tạo kèm shop trong cùng một transaction
userSchema.statics.register = async function ({ name, email, password, role, phone, shopName }) {
  if (await this.exists({ email })) throw new BusinessError('Email đã được sử dụng.');
  const passwordHash = await this.hashPassword(password);
  return runInTransaction(async (session) => {
    const [user] = await this.create([{ name, email, passwordHash, role, phone: phone || '' }], { session });
    if (role === 'seller') {
      await mongoose.model('Shop').create([{ owner: user._id, name: shopName }], { session });
    }
    return user;
  });
};

// Kiểm tra đăng nhập; ném BusinessError nếu sai mật khẩu hoặc tài khoản bị khóa
userSchema.statics.authenticate = async function (email, password) {
  const user = await this.findOne({ email });
  if (!user || !(await user.checkPassword(password))) throw new BusinessError('Email hoặc mật khẩu không đúng.');
  if (user.isLocked) throw new BusinessError('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
  return user;
};

// Admin khóa / mở khóa tài khoản (không áp dụng cho admin)
userSchema.statics.toggleLock = async function (userId) {
  const user = mongoose.isValidObjectId(userId) ? await this.findById(userId) : null;
  if (!user) throw new BusinessError('Không tìm thấy tài khoản.');
  if (user.role === 'admin') throw new BusinessError('Không thể khóa tài khoản admin.');
  user.isLocked = !user.isLocked;
  await user.save();
  return user;
};

// Lưu số điện thoại / địa chỉ lần đầu đặt hàng để điền sẵn cho lần sau
userSchema.methods.rememberShippingInfo = async function ({ phone, address }) {
  if (this.phone && this.address) return;
  this.phone = this.phone || phone;
  this.address = this.address || address;
  await this.save();
};

module.exports = mongoose.model('User', userSchema);
