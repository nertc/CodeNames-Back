function emitRoom({ roomUpdate$ }, roomId) {
  roomUpdate$.emit(roomId);
}

module.exports = {
  emitRoom,
};
