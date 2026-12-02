const mongoose = require('mongoose');

const shopSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Shop', shopSchema);
