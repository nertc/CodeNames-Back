const { emitRoom } = require("../emitRoom");
const { validateKeys } = require("../validate");
const { changeTurn } = require("./changeTurn");

function updateKeys(state, roomId, userId, keys) {
  const room = validateKeys(state, roomId, userId, keys);
  const { word, count } = keys;
  room.currentKey = { word, count };
  room.guessLeft = count + 1;
  changeTurn(room);
  emitRoom(state, roomId);
}

module.exports = {
  updateKeys,
};
