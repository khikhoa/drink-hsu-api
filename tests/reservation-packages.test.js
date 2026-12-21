const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const authPath = require.resolve("../middleware/auth");
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: {
  auth: (req, res, next) => { req.user = { _id: "0123456789abcdef01234567", role: "user" }; next(); },
  admin: (req, res, next) => next(),
} };
const Product = require("../models/Product");
const Reservation = require("../models/Reservation");
const Room = require("../models/Room");
Room.exists = async ({ number, type }) => type === (number <= 5 ? "single" : number <= 10 ? "group" : null);
const productId = "0123456789abcdef01234568";
Product.find = async () => [{ id: productId, _id: productId, name: "Trà", price: 25000 }];
let saved;
Reservation.reserve = async fields => { saved = fields; return fields; };
const server = require("../app").listen(0);
after(() => server.close());
const time = new Date(Math.ceil((Date.now() + 3600000) / 60000) * 60000).toISOString();
const send = body => fetch(`http://127.0.0.1:${server.address().port}/api/reservations`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const base = { name: "Khách", phone: "0901234567", time, items: [{ product: productId, quantity: 2, expectedPrice: 25000 }] };

test("room packages calculate server-side fees and drink totals", async () => {
  for (const [roomType, roomNumber, durationHours, fee] of [["single", 1, 6, 120000], ["single", 5, 12, 200000], ["group", 6, 6, 280000], ["group", 10, 12, 380000]]) {
    const response = await send({ ...base, roomType, roomNumber, durationHours });
    assert.equal(response.status, 201);
    const booking = await response.json();
    assert.equal(booking.roomNumber, roomNumber);
    assert.equal(booking.durationHours, durationHours);
    assert.equal(booking.roomFee, fee);
    assert.equal(booking.drinkTotal, 50000);
    assert.equal(booking.total, fee + 50000);
    assert.equal(saved.roomFee, fee);
    assert.equal(saved.drinkTotal, 50000);
    assert.equal(saved.total, fee + 50000);
    assert.equal(saved.endTime.getTime() - saved.time.getTime(), durationHours * 3600000);
  }
});

test("rejects mismatched room numbers and stale drink prices", async () => {
  assert.equal((await send({ ...base, roomType: "single", roomNumber: 6, durationHours: 6 })).status, 400);
  assert.equal((await send({ ...base, roomType: "single", roomNumber: 1, durationHours: 6, items: [{ ...base.items[0], expectedPrice: 1 }] })).status, 409);
});

test("publishes the room package prices used by reservation creation", async () => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/reservations/options`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { roomPackages: { single: { 6: 120000, 12: 200000 }, group: { 6: 280000, 12: 380000 } } });
});
