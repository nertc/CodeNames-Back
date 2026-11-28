const { emitRoom } = require("../emitRoom");
const { validateKeys } = require("../validate");
const { changeTurn } = require("./changeTurn");

function updateKeys(state, roomId, userId, keys) {
  validateKeys(state, roomId, userId, keys);

  const room = state.rooms[roomId];
  room.currentKey = keys;
  room.guessLeft = keys.count + 1;
  changeTurn(state, roomId);
  emitRoom(state, roomId);
}

module.exports = {
  updateKeys,
};
