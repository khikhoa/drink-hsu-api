const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  roomType: { type: String, enum: ["single", "double", "group"] },
  roomNumber: { type: Number, min: 1, max: 9999, validate: Number.isInteger },
  durationHours: { type: Number, enum: [6, 12] },
  endTime: { type: Date },
  occupiedMinutes: { type: [String], default: undefined, select: false },
  roomFee: { type: Number, min: 0, default: 0 },
  drinkItems: { type: [new mongoose.Schema({
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true }, price: { type: Number, required: true },
    size: { type: String, required: true }, sugar: { type: Number, required: true },
    ice: { type: Number, required: true }, topping: { type: String, required: true },
    quantity: { type: Number, required: true },
  }, { _id: false })], default: [] },
  drinkTotal: { type: Number, min: 0, default: 0 },
  total: { type: Number, min: 0, default: 0 },
  guests: { type: Number, required: true, min: 1, max: 6, validate: Number.isInteger },
  serviceDay: { type: String, immutable: true },
  queueNumber: { type: Number, min: 1, immutable: true },
  time: { type: Date, required: true },
  status: { type: String, enum: ["booked", "arrived", "completed", "cancelled"], default: "booked", required: true },
}, { timestamps: true });
schema.index({ roomNumber: 1, time: 1, endTime: 1, status: 1 });
schema.index({ occupiedMinutes: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["booked", "arrived"] }, occupiedMinutes: { $exists: true } } });
// Unnumbered reservations from v2 remain readable and can still change status.
schema.index({ serviceDay: 1, queueNumber: -1 }, {
  unique: true, partialFilterExpression: { queueNumber: { $exists: true } },
});
schema.statics.reserve = async function reserve(fields) {
  if (await this.exists({ status: { $in: ["booked", "arrived"] }, occupiedMinutes: { $exists: false } })) {
    const error = new Error("Có lượt đặt cũ chưa được phân phòng. Vui lòng liên hệ quán.");
    error.code = "LEGACY_RESERVATION";
    throw error;
  }
  const conflict = await this.exists({
    roomNumber: fields.roomNumber,
    status: { $in: ["booked", "arrived"] },
    time: { $lt: fields.endTime },
    endTime: { $gt: fields.time },
  });
  if (conflict) {
    const error = new Error("Phòng đã được đặt trong khoảng thời gian này.");
    error.code = "ROOM_CONFLICT";
    throw error;
  }
  const serviceDay = new Date(fields.time.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  const occupiedMinutes = Array.from({ length: fields.durationHours * 60 }, (_, i) => `${fields.roomNumber}:${fields.time.getTime() / 60000 + i}`);
  // The unique index arbitrates concurrent submissions, even across API workers.
  // A refused time slot consumes no number. Cancelled bookings retain theirs.
  for (let attempt = 0; attempt < 32; attempt++) {
    const last = await this.findOne({ serviceDay, queueNumber: { $exists: true } })
      .sort({ queueNumber: -1 }).select("queueNumber").lean();
    const queueNumber = (last?.queueNumber ?? 0) + 1;
    try {
      return await this.create({ ...fields, serviceDay, queueNumber, occupiedMinutes });
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.occupiedMinutes) {
        error.code = "ROOM_CONFLICT";
        error.message = "Phòng đã được đặt trong khoảng thời gian này.";
        throw error;
      }
      if (error.code !== 11000 || !error.keyPattern?.queueNumber) throw error;
    }
  }
  throw new Error("Reservation number contention");
};
module.exports = mongoose.model("Reservation", schema);
