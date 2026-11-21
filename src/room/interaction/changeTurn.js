const { validateRoomId } = require("../validate");

function changeTurn(state, roomId) {
  validateRoomId(state, roomId);

  const room = state.rooms[roomId];
  room.activePlayer++;
  room.activePlayer %= 2;
}

module.exports = {
  changeTurn,
};
