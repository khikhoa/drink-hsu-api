// Phụ thu theo ly (đồng). Frontend lấy bảng này qua GET /api/options.
const options = {
  sizes: { M: 0, L: 5000 },
  levels: [0, 30, 50, 70, 100],
  toppings: { 'Không thêm': 0, 'Trân châu đen': 5000, 'Thạch dừa': 5000, 'Kem cheese': 8000 },
  toppingImages: {
    'Trân châu đen': 'https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=160&q=80',
    'Thạch dừa': 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=160&q=80',
    'Kem cheese': 'https://images.unsplash.com/photo-1579954115545-a95591f28bfc?auto=format&fit=crop&w=160&q=80',
  },
};

function lineFor(product, item) {
  const { size = 'M', sugar = 100, ice = 100, topping = 'Không thêm' } = item;
  if (typeof size !== 'string' || !Object.hasOwn(options.sizes, size) ||
      typeof topping !== 'string' || !Object.hasOwn(options.toppings, topping) ||
      !options.levels.includes(sugar) || !options.levels.includes(ice)) return null;
  const price = product.price + options.sizes[size] + options.toppings[topping];
  if (!Number.isSafeInteger(price)) return null;
  return { product: product._id, name: product.name, size, sugar, ice, topping, price, quantity: item.quantity };
}
module.exports = { options, lineFor };
