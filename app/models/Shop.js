const mongoose = require('mongoose');

const shopSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { timestamps: true }
);

// Lấy shop của chủ shop; tự tạo nếu chưa có (tài khoản seller cũ chưa có shop)
shopSchema.statics.getOrCreateForOwner = async function (user) {
  return (await this.findOne({ owner: user._id })) || this.create({ owner: user._id, name: `Shop của ${user.name}` });
};

module.exports = mongoose.model('Shop', shopSchema);
