const mongoose = require('mongoose');
const connect = require('../database');
const Category = require('../models/Category');
const Product = require('../models/Product');
const menu = require('../data/menu.json');

async function seed() {
  await Promise.all([Category.init(), Product.init()]);
  for (const [group, name, price, description, image = ''] of menu) {
    const category = await Category.findOneAndUpdate(
      { name: group }, { $setOnInsert: { name: group } },
      { returnDocument: "after", upsert: true, runValidators: true, timestamps: false }
    );
    const now = new Date();
    await Product.updateOne({ name, category: category._id },
      { $setOnInsert: { name, category: category._id, price, description, available: true, image, createdAt: now, updatedAt: now } },
      { upsert: true, runValidators: true, timestamps: false });
  }
  console.log('drink_hsu · ' + await Category.countDocuments() + ' danh mục · ' + await Product.countDocuments() + ' đồ uống');
}
module.exports = seed;
if (require.main === module) connect().then(seed).catch(error => {
  console.error('Nạp dữ liệu thất bại.', error.name, error.code || '', 'Kiểm tra MONGODB_URI và dịch vụ MongoDB.');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
