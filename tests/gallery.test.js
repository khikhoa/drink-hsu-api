const test = require('node:test');
const assert = require('node:assert/strict');
const gallery = require('../gallery');
const cover = '/api/images/0123456789abcdeffedcba98';
const other = 'https://example.org/coffee.jpg';
test('Read old product and take first photo as cover after reorder', () => {
  assert.deepEqual(gallery({image:cover}),{images:[cover],image:cover});
  assert.equal(gallery({image:cover,images:[other,cover]}).image,other);
  assert.deepEqual(gallery({image:cover,images:[]}),{image:'',images:[]});
});
test('Reject malformed galleries, duplicate entries and oversized lists', () => {
  for (const images of ['x', [null], [cover,cover], ['file:///a'],['/api/images/no'],
      Array.from({length:7},(_,i)=>other+i)]) assert.equal(gallery({images}), null);
});
