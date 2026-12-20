'use strict';
// Chép vào drink-hsu-back (cạnh server.js). Chạy bằng node tao-admin.js
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const email = 'admin@drinkhsu.com';

async function main() {
  process.chdir(__dirname);
  if (!fs.existsSync('./database.js') || !fs.existsSync('./models/User.js')) {
    console.error('Hãy đặt tao-admin.js trong thư mục drink-hsu-back, cạnh server.js.');
    process.exitCode = 1;
    return;
  }
  const connect = require('./database');
  if (!process.env.MONGODB_URI) {
    console.error('Chưa có cấu hình MongoDB. Chạy npm run setup, kiểm tra .env rồi chạy lại.');
    process.exitCode = 1;
    return;
  }
  const mongoose = require('mongoose');
  const User = require('./models/User');
  const bcrypt = require('bcryptjs');
  try {
    await connect();
    if (mongoose.connection.name !== 'drink_hsu') throw new Error('Sai database');
    await User.init();
    const existing = await User.findOne({ email }).select('role').lean();
    if (existing) {
      console.log(existing.role === 'admin'
        ? 'Tài khoản Admin đã có. Mật khẩu vẫn giữ nguyên.'
        : 'Email đã có tài khoản khách. Chưa thay đổi tài khoản. Nếu đây là tài khoản của bạn, chạy npm run admin -- ' + email);
      return;
    }
    const password = randomBytes(16).toString('base64url');
    await User.create({ name: 'Admin', email, role: 'admin', password: await bcrypt.hash(password, 12) });
    console.log('Đã tạo Admin trong drink_hsu.users');
    console.log('Email: ' + email);
    console.log('Mật khẩu: ' + password);
    console.log('Hãy lưu mật khẩu ngay vào nơi riêng tư. Chương trình chỉ hiện mật khẩu một lần.');
  } finally {
    await mongoose.disconnect();
  }
}
main().catch(error => {
  process.exitCode = 1;
  if (error.code === 'MODULE_NOT_FOUND') console.error('Chạy npm ci trong thư mục drink-hsu-back rồi thử lại.');
  else if (error.code === 11000) console.error('Dữ liệu đã tồn tại. Không ghi đè tài khoản.');
  else console.error('Chưa xác nhận được việc tạo Admin. Kiểm tra kết nối MongoDB, tệp .env và collection users.', error.name);
});
