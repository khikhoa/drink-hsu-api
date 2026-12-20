require('dotenv').config();
const mongoose = require('mongoose');
module.exports = async function connect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Thiếu MONGODB_URI. Chạy npm run setup trước.');
  // Tách dữ liệu của Drink HSU khỏi các bài tập khác trên cùng máy chủ.
  await mongoose.connect(uri, { dbName: 'drink_hsu', serverSelectionTimeoutMS: 10000 });
};
