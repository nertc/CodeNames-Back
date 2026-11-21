const { validateRoomId } = require("./validate");

function changeOnlineState(state, roomId, userId, online) {
  const { rooms } = state;
  validateRoomId(state, roomId);
  if (online) {
    rooms[roomId].isOnline[userId] = true;
  } else {
    delete rooms[roomId].isOnline[userId];
  }
}

module.exports = {
  changeOnlineState,
};
