const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const authPath = require.resolve("../middleware/auth");
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: {
  auth: (req, res, next) => { req.user = { role: req.headers["x-role"] || "user" }; next(); },
  admin: (req, res, next) => req.user.role === "admin" ? next() : res.status(403).json({ message: "Không có quyền quản trị." }),
} };
const Order = require("../models/Order");
const Product = require("../models/Product");
let pipeline;
Order.aggregate = async (stages) => { pipeline = stages; return [{ _id: "2026-12-07", total: 50000, orderCount: 1 }]; };
const server = require("../app").listen(0);
after(() => server.close());
const request = (path, options = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options);

test("weekly revenue requires admin and returns seven Vietnam-local days", async () => {
  assert.equal((await request("/api/admin/revenue?date=2026-12-09")).status, 403);
  const response = await request("/api/admin/revenue?date=2026-12-09", { headers: { "x-role": "admin" } });
  const data = await response.json();
  assert.equal(data.startDate, "2026-12-07");
  assert.equal(data.endDate, "2026-12-13");
  assert.equal(data.days.length, 7);
  assert.equal(data.total, 50000);
  assert.equal(data.days[1].total, 0);
  assert.equal(pipeline[0].$match.status, "completed");
  assert.equal(pipeline[2].$match.revenueDate.$gte.toISOString(), "2026-12-06T17:00:00.000Z");
  assert.equal(pipeline[2].$match.revenueDate.$lt.toISOString(), "2026-12-13T17:00:00.000Z");
  assert.equal((await request("/api/admin/revenue?date=2026-02-30", { headers: { "x-role": "admin" } })).status, 400);
});

test("delivery orders require an address and no arrival time", async () => {
  const response = await request("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ recipient: "Khach", phone: "0901234567", items: [] }) });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /địa chỉ/i);
  const next = await request("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ recipient: "Khach", phone: "0901234567", address: "12 Nguyễn Trãi", fulfillment: "delivery", items: [] }) });
  assert.equal(next.status, 400);
  assert.match((await next.json()).message, /giỏ hàng/i);
});

test("creates a delivery order without an arrival time", async () => {
  const productId = "0123456789abcdef01234568";
  Product.find = async () => [{ id: productId, _id: productId, name: "Trà", price: 25000 }];
  let saved;
  Order.create = async (fields) => { saved = fields; return fields; };
  const response = await request("/api/orders", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ recipient: "Khach", phone: "0901234567", address: " 12 Nguyễn Trãi ", fulfillment: "delivery", items: [{ product: productId, quantity: 2 }] }),
  });
  assert.equal(response.status, 201);
  assert.equal(saved.address, "12 Nguyễn Trãi");
  assert.equal(saved.fulfillment, "delivery");
  assert.equal(saved.payment, "cash_on_delivery");
  assert.equal(saved.arrivalTime, undefined);
  assert.equal(saved.total, 50000);
});
