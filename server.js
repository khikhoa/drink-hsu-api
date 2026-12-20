const connect = require('./database');
const mongoose = require('mongoose');
const app = require('./app');
async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error('Thiếu JWT_SECRET dài ít nhất 32 ký tự. Kiểm tra drink-hsu-back/.env');
    process.exitCode = 1;
    return;
  }
  await connect();
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  await require('./scripts/init-online')();
  console.log('Đã kết nối MongoDB · ' + mongoose.connection.name);
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, '0.0.0.0', () => console.log('API sẵn sàng · cổng ' + port + ' · /api/health'));
  server.on('error', async error => {
    console.error('Không mở được cổng', port, error.code);
    process.exitCode = 1;
    await mongoose.disconnect();
  });
}
start().catch(async error => {
  console.error('Kết nối hoặc khởi tạo MongoDB thất bại.', error.name, error.code || '', 'Kiểm tra .env và dịch vụ MongoDB.');
  process.exitCode = 1;
  await mongoose.disconnect();
});
