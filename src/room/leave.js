const { changeOnlineState } = require("./changeOnlineState");
const { validateRoomId } = require("./validate");

function leaveRoom(state, roomId, userId) {
  const { rooms } = state;
  validateRoomId(state, roomId);
  const room = rooms[roomId];
  changeOnlineState(state, roomId, userId, false);

  if (!Object.getOwnPropertyNames(room.isOnline).length) {
    delete rooms[roomId];
  }
}

module.exports = {
  leaveRoom,
};
