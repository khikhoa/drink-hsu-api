const test = require('node:test');
const assert = require('node:assert/strict');
const { lineFor } = require('../drinks');
const p = { _id: 'id1', name:'Trà sữa', price:30000 };
test('Giá gốc từ database và phụ thu theo ly', () => {
  const result = lineFor(p, { price:1, size:'L', sugar:50, ice:0, topping:'Trân châu đen', quantity:2 });
  assert.equal(result.price,40000);
  assert.equal(result.price * result.quantity,80000);
  assert.equal(result.ice,0);
  assert.equal(lineFor(p, { quantity:1 }).price,30000);
});
test('Từ chối tùy chọn ngoài menu', () => {
  for (const item of [{size:'XL'}, {sugar:45}, {ice:-1}, {topping:'khác'}])
    assert.equal(lineFor(p,item),null);
});
test('Danh mục và đồ uống mẫu không trùng tên', () => {
  const menu = require('../data/menu.json');
  assert.equal(new Set(menu.map(row => row[0])).size,8);
  assert.equal(new Set(menu.map(row => row[1])).size,55);
  assert.equal(menu.slice(15).filter(row => /^https:\/\//.test(row[4])).length, 40);
});
