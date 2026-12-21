const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  number: { type: Number, required: true, min: 1, max: 9999, validate: Number.isInteger, unique: true, immutable: true },
  type: { type: String, enum: ["single", "group"], required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  image: { type: String, required: true, maxlength: 2048 },
}, { timestamps: true });

module.exports = mongoose.model("Room", schema);
