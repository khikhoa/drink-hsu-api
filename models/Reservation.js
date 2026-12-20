const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  guests: { type: Number, required: true, min: 1, max: 6, validate: Number.isInteger },
  serviceDay: { type: String, immutable: true },
  queueNumber: { type: Number, min: 1, immutable: true },
  time: { type: Date, required: true },
  status: { type: String, enum: ["booked", "arrived", "completed", "cancelled"], default: "booked", required: true },
}, { timestamps: true });
schema.index({ time: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["booked", "arrived"] } } });
// Unnumbered reservations from v2 remain readable and can still change status.
schema.index({ serviceDay: 1, queueNumber: -1 }, {
  unique: true, partialFilterExpression: { queueNumber: { $exists: true } },
});
schema.statics.reserve = async function reserve(fields) {
  const serviceDay = new Date(fields.time.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  // The unique index arbitrates concurrent submissions, even across API workers.
  // A refused time slot consumes no number. Cancelled bookings retain theirs.
  for (let attempt = 0; attempt < 32; attempt++) {
    const last = await this.findOne({ serviceDay, queueNumber: { $exists: true } })
      .sort({ queueNumber: -1 }).select("queueNumber").lean();
    const queueNumber = (last?.queueNumber ?? 0) + 1;
    try {
      return await this.create({ ...fields, serviceDay, queueNumber });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.queueNumber) throw error;
    }
  }
  throw new Error("Reservation number contention");
};
module.exports = mongoose.model("Reservation", schema);
