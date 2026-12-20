const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
for (const folder of ['drink-hsu-back', 'drink-hsu-front']) {
  const target = path.resolve(__dirname, '../..', folder, '.env');
  const example = fs.readFileSync(target + '.example', 'utf8');
  if (fs.existsSync(target)) {
    console.log('Giữ nguyên ' + folder + '/.env');
    continue;
  }
  fs.writeFileSync(target, example.replace(/^JWT_SECRET=$/m, 'JWT_SECRET=' + randomBytes(48).toString('hex')), { flag:'wx', mode:0o600 });
  console.log('Đã tạo ' + folder + '/.env');
}
