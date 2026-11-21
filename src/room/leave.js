function leaveRoom({ rooms }, roomId, userId) {
  const room = rooms[roomId];
  if (room?.isOnline.delete(userId) && room.isOnline.size === 0) {
    delete rooms[roomId];
  }
}

module.exports = { leaveRoom };
