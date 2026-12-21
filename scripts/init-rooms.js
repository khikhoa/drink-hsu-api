const mongoose = require("mongoose");
const Room = require("../models/Room");

const roomImages = [
  "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800&q=80",
  "https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=800&q=80",
  "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=800&q=80",
  "https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=800&q=80",
  "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800&q=80",
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&q=80",
  "https://images.unsplash.com/photo-1540518614846-7eded433c457?w=800&q=80",
  "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800&q=80",
  "https://images.unsplash.com/photo-1591088398332-8a7791972843?w=800&q=80",
  "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=800&q=80",
];

module.exports = async function initRooms() {
  const flags = mongoose.connection.db.collection("drink_setup");
  if (!(await flags.findOne({ _id: "rooms-v1", done: true }))) {
    await Room.bulkWrite(roomImages.map((image, index) => ({
      updateOne: {
        filter: { number: index + 1 },
        update: { $setOnInsert: { number: index + 1, type: index < 5 ? "single" : "group", name: `Phòng ${String(index + 1).padStart(2, "0")}`, image } },
        upsert: true,
      },
    })));
    await flags.updateOne({ _id: "rooms-v1" }, { $set: { done: true } }, { upsert: true });
  }
  if (await flags.findOne({ _id: "rooms-v2", done: true })) return;
  const previousIds = [1018, 1015, 1036, 1040, 1043, 1050, 106, 112, 122, 164];
  await Room.bulkWrite(roomImages.map((image, index) => ({
    updateOne: {
      filter: { number: index + 1, image: `https://picsum.photos/id/${previousIds[index]}/800/500` },
      update: { $set: { image } },
    },
  })));
  await flags.updateOne({ _id: "rooms-v2" }, { $set: { done: true } }, { upsert: true });
};
