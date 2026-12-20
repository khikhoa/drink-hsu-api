'use strict';
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const seed = require('./seed');

// Run before accepting traffic. The setup flag is stored in this database,
// so a service restart won't bring back deleted products or admin accounts.
module.exports = async function initialize() {
  if (process.env.DRINK_INIT !== 'yes') return;
  const flags = mongoose.connection.db.collection('drink_setup');
  const id = 'online-v1';
  let state = await flags.findOne({ _id: id });
  if (state?.done) return;
  if (!state) {
    const [user, category, product] = await Promise.all([
      User.exists({}), Category.exists({}), Product.exists({})
    ]);
    await flags.updateOne({ _id: id }, { $setOnInsert: {
      createAdmin: !user, createMenu: !category && !product, done: false
    } }, { upsert: true });
    state = await flags.findOne({ _id: id });
  }
  if (state.createAdmin && !(await User.exists({}))) {
    const value = process.env.INITIAL_ADMIN_PASSWORD || '';
    if (value.length < 16 || Buffer.byteLength(value) > 72) {
      throw new Error('INITIAL_ADMIN_PASSWORD must contain at least 16 characters and at most 72 bytes');
    }
    await User.create({ email:'admin@drinkhsu.com', name:'Admin', role:'admin',
      password:await bcrypt.hash(value,12) });
    console.log('Đã tạo admin đầu tiên. Xem INITIAL_ADMIN_PASSWORD trong Render.');
  }
  if (state.createMenu) await seed();
  await flags.updateOne({ _id:id }, { $set: { done:true, finishedAt:new Date() } });
};
