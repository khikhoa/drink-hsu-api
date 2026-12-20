const mongoose = require('mongoose');
module.exports = mongoose.model('Product', new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 2000 },
  price: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  image: { type: String, default: '', maxlength: 2048 },
  images: { type: [{ type: String, maxlength: 2048 }], default: undefined,
    validate: { validator: list => list.length <= 6, message: 'Tối đa 6 ảnh' } },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  available: { type: Boolean, default: true }
}, { timestamps: true }));
