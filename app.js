const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("./models/User");
const Category = require("./models/Category");
const Product = require("./models/Product");
const Order = require("./models/Order");
const { auth, admin } = require("./middleware/auth");
const multer = require("multer");
const Image = require("./models/Image");
const gallery = require("./gallery");
const Reservation = require("./models/Reservation");
const Room = require("./models/Room");
const { options, lineFor } = require("./drinks");
const { roomPackages, roomFeeFor } = require("./roomPackages");
const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "32kb" }));
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, message) => res.status(400).json({ message });
const text = (value, max) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= max;
const id = (value) =>
  typeof value === "string" && mongoose.isValidObjectId(value);
app.get("/api/options", (req, res) => res.json(options));
app.get("/api/reservations/options", (req, res) => res.json({ roomPackages }));
app.get("/api/rooms", auth, wrap(async (req, res) => res.json(await Room.find().sort({ number: 1 }))));
app.post("/api/rooms", auth, admin, wrap(async (req, res) => {
  const { number, type, name, image } = req.body || {};
  if (!Number.isInteger(number) || number < 1 || number > 9999 || !["single", "group"].includes(type) || !text(name, 100) || !gallery({ image }) || !image) return bad(res, "Thông tin phòng hoặc ảnh không hợp lệ.");
  try { res.status(201).json(await Room.create({ number, type, name, image })); }
  catch (error) { if (error.code === 11000) return res.status(409).json({ message: "Số phòng đã tồn tại." }); throw error; }
}));
app.patch("/api/rooms/:id", auth, admin, wrap(async (req, res) => {
  const { name, image } = req.body || {};
  if (!id(req.params.id) || !text(name, 100) || !image || !gallery({ image })) return bad(res, "Thông tin phòng hoặc ảnh không hợp lệ.");
  const room = await Room.findByIdAndUpdate(req.params.id, { name, image }, { returnDocument: "after", runValidators: true });
  if (!room) return res.status(404).json({ message: "Không tìm thấy phòng." });
  res.json(room);
}));
app.get("/api/health", wrap(async (req, res) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ status: "offline" });
  await mongoose.connection.db.command({ ping: 1 });
  res.json({ status: "ok", database: mongoose.connection.name });
}));
app.get("/api/favorites", auth, wrap(async (req, res) => {
  const user = await User.findById(req.user._id).populate({ path: "favorites", populate: { path: "category", select: "name" } });
  res.json(user.favorites);
}));
app.put("/api/favorites/:id", auth, wrap(async (req, res) => {
  if (!id(req.params.id)) return bad(res, "Mã đồ uống không hợp lệ.");
  if (!(await Product.exists({ _id: req.params.id }))) return res.status(404).json({ message: "Không tìm thấy đồ uống." });
  await User.updateOne({ _id: req.user._id }, { $addToSet: { favorites: req.params.id } });
  res.json({ message: "Đã thêm đồ uống yêu thích." });
}));
app.delete("/api/favorites/:id", auth, wrap(async (req, res) => {
  if (!id(req.params.id)) return bad(res, "Mã đồ uống không hợp lệ.");
  await User.updateOne({ _id: req.user._id }, { $pull: { favorites: req.params.id } });
  res.json({ message: "Đã bỏ đồ uống yêu thích." });
}));
app.get("/api/reservations", auth, wrap(async (req, res) => {
  const filter = req.user.role === "admin" && req.query.all === "true" ? {} : { user: req.user._id };
  res.json(await Reservation.find(filter).sort({ time: -1 }));
}));
app.post("/api/reservations", auth, wrap(async (req, res) => {
  const { name, phone, roomType, roomNumber, durationHours, time, items = [] } = req.body || {};
  const roomGuests = { single: 1, double: 2, group: 6 };
  const selectedGuests = roomGuests[roomType];
  const date = typeof time === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time) ? new Date(time) : new Date(NaN);
  const hours = Number(durationHours);
  const room = Number(roomNumber);
  const validRoom = Number.isInteger(room) && room >= 1 && room <= 9999 && ["single", "group"].includes(roomType);
  const end = new Date(date.getTime() + hours * 3600000);
  if (!text(name, 100) || !text(phone, 20) || !/^[+\d\s().-]{8,20}$/.test(phone) || !Object.hasOwn(roomGuests, roomType) || !validRoom || ![6, 12].includes(hours) || !Number.isInteger(selectedGuests) || selectedGuests < 1 || selectedGuests > 6 || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now() || date.getUTCSeconds() !== 0 || date.getUTCMilliseconds() !== 0)
    return bad(res, "Kiểm tra tên, số điện thoại, loại phòng, số phòng, gói giờ và thời gian đến.");
  if (!Array.isArray(items) || items.length > 50) return bad(res, "Danh sách đồ uống không hợp lệ.");
  if (items.some(i => !i || !id(i.product) || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 100)) return bad(res, "Đồ uống hoặc số lượng không hợp lệ.");
  if (!(await Room.exists({ number: room, type: roomType }))) return bad(res, "Phòng không tồn tại hoặc không thuộc loại phòng đã chọn.");
  try {
    const ids = [...new Set(items.map(i => i?.product?.toLowerCase()).filter(Boolean))];
    const products = await Product.find({ _id: { $in: ids }, available: true });
    if (products.length !== ids.length) return bad(res, "Có đồ uống không tồn tại hoặc đã ngừng bán.");
    const byId = new Map(products.map(p => [p.id, p]));
    const drinkItems = items.map(i => lineFor(byId.get(i.product.toLowerCase()), i));
    if (drinkItems.includes(null)) return bad(res, "Tùy chọn đồ uống không hợp lệ.");
    const keys = drinkItems.map(i => JSON.stringify([String(i.product), i.size, i.sugar, i.ice, i.topping]));
    if (new Set(keys).size !== keys.length) return bad(res, "Vui lòng gộp các ly có cùng tùy chọn.");
    if (drinkItems.some((i, k) => items[k].expectedPrice !== undefined && items[k].expectedPrice !== i.price)) return res.status(409).json({ message: "Giá đã thay đổi. Hãy chọn lại đồ uống." });
    const drinkTotal = drinkItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const roomFee = roomFeeFor(roomType, hours);
    if (!Number.isSafeInteger(roomFee + drinkTotal)) return bad(res, "Tổng tiền không hợp lệ.");
    res.status(201).json(await Reservation.reserve({ user: req.user._id, name, phone, roomType, roomNumber: room, durationHours: hours, endTime: end, roomFee, drinkItems, drinkTotal, total: roomFee + drinkTotal, guests: selectedGuests, time: date }));
  } catch (error) {
    if (["ROOM_CONFLICT", "LEGACY_RESERVATION"].includes(error.code)) return res.status(409).json({ message: error.message });
    if (error.code === 11000) return res.status(409).json({ message: "Khung giờ này đã có khách đặt. Vui lòng chọn giờ khác." });
    throw error;
  }
}));
app.patch("/api/reservations/:id/status", auth, admin, wrap(async (req, res) => {
  if (!id(req.params.id) || !["arrived", "completed", "cancelled"].includes(req.body?.status)) return bad(res, "Trạng thái hoặc mã đặt phòng không hợp lệ.");
  const previous = req.body.status === "completed" ? "arrived" : "booked";
  const reservation = await Reservation.findOneAndUpdate({ _id: req.params.id, status: previous }, { status: req.body.status }, { returnDocument: "after", runValidators: true });
  if (!reservation) return res.status(409).json({ message: "Không tìm thấy lượt đặt hoặc trạng thái đã thay đổi." });
  res.json(reservation);
}));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
app.post("/api/uploads", auth, admin, upload.single("image"), wrap(async (req, res) => {
  const data = req.file?.buffer;
  const jpeg = data && data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const png = data && data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp = data && data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP";
  if (!jpeg && !png && !webp) return bad(res, "Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.");
  const image = await Image.create({ data, contentType: jpeg ? "image/jpeg" : png ? "image/png" : "image/webp" });
  res.status(201).json({ url: `/api/images/${image.id}` });
}));
app.get("/api/images/:id", wrap(async (req, res) => {
  if (!id(req.params.id)) return bad(res, "Mã ảnh không hợp lệ.");
  const image = await Image.findById(req.params.id);
  if (!image) return res.status(404).json({ message: "Không tìm thấy ảnh." });
  res.set("Cache-Control", "public, max-age=86400");
  res.type(image.contentType).send(image.data);
}));
app.post(
  "/api/auth/register",
  wrap(async (req, res) => {
    const { name, email, password } = req.body || {};
    if (
      !text(name, 100) ||
      !text(email, 254) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      return bad(
        res,
        "Tên, email hoặc mật khẩu không hợp lệ (mật khẩu từ 8 ký tự, tối đa 72 byte).",
      );
    await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 12),
    });
    res.status(201).json({ message: "Đăng ký thành công." });
  }),
);
app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const { email, password } = req.body || {};
    if (
      !text(email, 254) ||
      typeof password !== "string" ||
      Buffer.byteLength(password) > 72
    )
      return bad(res, "Thông tin đăng nhập không hợp lệ.");
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res
        .status(401)
        .json({ message: "Email hoặc mật khẩu không đúng." });
    const token = jwt.sign({}, process.env.JWT_SECRET, {
      subject: String(user._id),
      expiresIn: "7d",
      algorithm: "HS256",
    });
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  }),
);
app.get("/api/auth/me", auth, (req, res) =>
  res.json({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    role: req.user.role,
  }),
);
app.get(
  "/api/categories",
  wrap(async (req, res) => res.json(await Category.find().sort("name"))),
);
app.post(
  "/api/categories",
  auth,
  admin,
  wrap(async (req, res) => {
    if (!text(req.body?.name, 100))
      return bad(res, "Tên danh mục không hợp lệ.");
    res.status(201).json(await Category.create({ name: req.body.name }));
  }),
);
app.patch(
  "/api/categories/:id",
  auth,
  admin,
  wrap(async (req, res) => {
    if (!id(req.params.id)) return bad(res, "Mã danh mục không hợp lệ.");
    if (!text(req.body?.name, 100)) return bad(res, "Tên danh mục không hợp lệ.");
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { name: req.body.name.trim() },
      { returnDocument: "after", runValidators: true },
    );
    if (!category) return res.status(404).json({ message: "Không tìm thấy danh mục." });
    res.json(category);
  }),
);
app.get(
  "/api/products",
  wrap(async (req, res) => {
    const filter = {};
    if (req.query.search) {
      if (!text(req.query.search, 100))
        return bad(res, "Từ khóa không hợp lệ.");
      filter.name = {
        $regex: req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    }
    if (req.query.category) {
      if (!id(req.query.category)) return bad(res, "Danh mục không hợp lệ.");
      filter.category = req.query.category;
    }
    res.json(
      await Product.find(filter).populate("category", "name").sort("name"),
    );
  }),
);
app.get(
  "/api/products/:id",
  wrap(async (req, res) => {
    if (!id(req.params.id)) return bad(res, "Mã đồ uống không hợp lệ.");
    const product = await Product.findById(req.params.id).populate(
      "category",
      "name",
    );
    if (!product)
      return res.status(404).json({ message: "Không tìm thấy đồ uống." });
    res.json(product);
  }),
);
async function saveProduct(req, res, editing) {
  const {
    name,
    description = "",
    price,
    category,
    available = true,
  } = req.body || {};
  if (
    !text(name, 100) ||
    typeof description !== "string" ||
    description.length > 2000 ||
    !Number.isSafeInteger(price) ||
    price < 0 ||
    !id(category) ||
    typeof available !== "boolean"
  )
    return bad(res, "Thông tin đồ uống không hợp lệ.");
  if (!(await Category.exists({ _id: category })))
    return bad(res, "Danh mục không tồn tại.");
  if (editing && !id(req.params.id)) return bad(res, "Mã đồ uống không hợp lệ.");
  const photos = gallery(req.body);
  if (!photos) return bad(res, "Chỉ chọn tối đa 6 ảnh khác nhau với đường dẫn hợp lệ.");
  const values = { name, description, price, category, available };
  if (!editing || req.body.images !== undefined || req.body.image !== undefined) {
    Object.assign(values, photos);
    if (editing && req.body.images === undefined) {
      // A client from v1 only sends the cover. Preserve other images.
      const old = await Product.findById(req.params.id).select("images").lean();
      const rest = (old?.images || []).slice(1).filter(url => url !== photos.image);
      values.images = [...photos.images, ...rest];
      values.image = values.images[0] || "";
    }
  }
  const product = editing
    ? await Product.findByIdAndUpdate(req.params.id, values, {
        returnDocument: "after",
        runValidators: true,
      })
    : await Product.create(values);
  if (!product) return res.status(404).json({ message: "Không tìm thấy đồ uống." });
  res.status(editing ? 200 : 201).json(product);
}
app.post(
  "/api/products",
  auth,
  admin,
  wrap((req, res) => saveProduct(req, res, false)),
);
app.put(
  "/api/products/:id",
  auth,
  admin,
  wrap((req, res) => saveProduct(req, res, true)),
);
app.post(
  "/api/orders",
  auth,
  wrap(async (req, res) => {
    const { recipient, phone, address, fulfillment = "delivery", note = "", items } = req.body || {};
    if (!text(recipient, 100)) return bad(res, "Vui lòng nhập tên người nhận (tối đa 100 ký tự).");
    if (!text(phone, 20) || !/^[+\d\s().-]{8,20}$/.test(phone)) return bad(res, "Số điện thoại không hợp lệ (8–20 ký tự).");
    if (fulfillment !== "delivery" || !text(address, 300)) return bad(res, "Vui lòng nhập địa chỉ giao hàng (tối đa 300 ký tự).");
    if (typeof note !== "string" || note.length > 500) return bad(res, "Ghi chú không được vượt quá 500 ký tự.");
    if (!Array.isArray(items) || !items.length) return bad(res, "Giỏ hàng đang trống.");
    if (items.length > 50) return bad(res, "Đơn hàng có tối đa 50 đồ uống khác nhau.");
    if (items.some(
        (i) =>
          !i ||
          !id(i.product) ||
          !Number.isInteger(i.quantity) ||
          i.quantity < 1 ||
          i.quantity > 100,
      )) return bad(res, "Đồ uống hoặc số lượng không hợp lệ (mỗi lựa chọn từ 1 đến 100 ly).");
    const ids = [...new Set(items.map(i => i.product.toLowerCase()))];
    const products = await Product.find({ _id: { $in: ids }, available: true });
    if (products.length !== ids.length) return bad(res, "Có đồ uống không tồn tại hoặc đã ngừng bán.");
    const byId = new Map(products.map(p => [p.id, p]));
    const snapshots = items.map(i => lineFor(byId.get(i.product.toLowerCase()), i));
    if (snapshots.includes(null)) return bad(res, "Tùy chọn đồ uống không hợp lệ.");
    const keys = snapshots.map(i => JSON.stringify([String(i.product), i.size, i.sugar, i.ice, i.topping]));
    if (new Set(keys).size !== keys.length) return bad(res, "Vui lòng gộp các ly có cùng tùy chọn.");
    if (snapshots.some((i, k) => items[k].expectedPrice !== undefined && items[k].expectedPrice !== i.price))
      return res.status(409).json({ message: "Giá đã thay đổi. Hãy tải lại thực đơn và chọn lại đồ uống." });
    const total = snapshots.reduce((sum, i) => sum + i.price * i.quantity, 0);
    if (!Number.isSafeInteger(total))
      return bad(res, "Tổng tiền không hợp lệ.");
    res
      .status(201)
      .json(
        await Order.create({
          user: req.user._id,
          recipient,
          phone,
          address: address.trim(),
          fulfillment: "delivery",
          payment: "cash_on_delivery",
          note,
          items: snapshots,
          total,
        }),
      );
  }),
);
app.get(
  "/api/orders",
  auth,
  wrap(async (req, res) =>
    res.json(
      await Order.find(
        req.user.role === "admin" && req.query.all === "true"
          ? {}
          : { user: req.user._id },
      ).sort({ createdAt: -1 }),
    ),
  ),
);
app.get(
  "/api/admin/revenue",
  auth,
  admin,
  wrap(async (req, res) => {
    const date = req.query.date;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad(res, "Vui lòng chọn ngày hợp lệ (YYYY-MM-DD).");
    const selected = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(selected.getTime()) || selected.toISOString().slice(0, 10) !== date || selected.getUTCFullYear() < 2000 || selected.getUTCFullYear() > 9998)
      return bad(res, "Ngày không hợp lệ.");
    selected.setUTCDate(selected.getUTCDate() - (selected.getUTCDay() + 6) % 7);
    const startDate = selected.toISOString().slice(0, 10);
    const start = new Date(selected.getTime() - 7 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 7 * 86400000);
    const result = await Order.aggregate([
      { $match: { status: "completed" } },
      { $addFields: { revenueDate: { $ifNull: ["$completedAt", "$updatedAt"] } } },
      { $match: { revenueDate: { $gte: start, $lt: end } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$revenueDate", timezone: "Asia/Ho_Chi_Minh" } }, total: { $sum: "$total" }, orderCount: { $sum: 1 } } },
    ]);
    const days = Array.from({ length: 7 }, (_, index) => {
      const key = new Date(selected.getTime() + index * 86400000).toISOString().slice(0, 10);
      const found = result.find((day) => day._id === key);
      return { date: key, total: found?.total ?? 0, orderCount: found?.orderCount ?? 0 };
    });
    res.json({ startDate, endDate: days[6].date, total: days.reduce((sum, day) => sum + day.total, 0), orderCount: days.reduce((sum, day) => sum + day.orderCount, 0), days });
  }),
);
app.get(
  "/api/orders/:id",
  auth,
  wrap(async (req, res) => {
    if (!id(req.params.id)) return bad(res, "Mã đơn không hợp lệ.");
    const order = await Order.findOne({
      _id: req.params.id,
      ...(req.user.role === "admin" ? {} : { user: req.user._id }),
    });
    if (!order)
      return res.status(404).json({ message: "Không tìm thấy đơn hàng." });
    res.json(order);
  }),
);
app.patch(
  "/api/orders/:id/status",
  auth,
  admin,
  wrap(async (req, res) => {
    if (
      !id(req.params.id) ||
      !["preparing", "delivering", "completed", "cancelled"].includes(
        req.body?.status,
      )
    )
      return bad(res, "Trạng thái hoặc mã đơn không hợp lệ.");
    const transitions = {
      preparing: { status: "pending" },
      delivering: { status: "preparing", fulfillment: "delivery" },
      completed: { $or: [{ status: "delivering", fulfillment: "delivery" }, { status: "preparing", fulfillment: "pickup" }] },
      cancelled: { status: "pending" },
    };
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, ...transitions[req.body.status] },
      { status: req.body.status, ...(req.body.status === "completed" ? { completedAt: new Date() } : {}) },
      { returnDocument: "after", runValidators: true },
    );
    if (!order)
      return res.status(409).json({ message: "Không tìm thấy đơn hoặc trạng thái đã thay đổi." });
    res.json(order);
  }),
);
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError)
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Ảnh vượt quá 5 MB." : "Tệp tải lên không hợp lệ." });
  if (error.code === 11000)
    return res.status(409).json({ message: "Dữ liệu đã tồn tại." });
  if (error.type === "entity.parse.failed")
    return res.status(400).json({ message: "JSON không hợp lệ." });
  if (error.type === "entity.too.large")
    return res.status(413).json({ message: "Dữ liệu quá lớn." });
  console.error("Request failed:", error.name);
  res.status(500).json({ message: "Lỗi máy chủ." });
});
module.exports = app;
