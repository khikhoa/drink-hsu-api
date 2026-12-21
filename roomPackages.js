const roomPackages = {
  single: { 6: 120000, 12: 200000 },
  group: { 6: 280000, 12: 380000 },
};

function roomFeeFor(roomType, durationHours) {
  return roomPackages[roomType]?.[durationHours];
}

module.exports = { roomPackages, roomFeeFor };
