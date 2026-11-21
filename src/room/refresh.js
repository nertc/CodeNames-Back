const { ForbiddenError } = require("../errors/forbiddenError");
const { emitRoom } = require("./emitRoom");
const { validateUserId } = require("./validate");

async function refreshRoom(state, roomId, userId) {
  const { rooms, generateBoard } = state;
  validateUserId(state, roomId, userId);
  const room = rooms[roomId];
  if (room.refreshing) {
    throw new ForbiddenError("Room is already refreshing");
  }
  room.refreshing = true;
  const guide = (room.guide + 1) % 2;
  const words = await generateBoard();
  const { players, isOnline } = room;
  const newRoom = {
    players,
    guide,
    words,
    currentKey: {},
    activePlayer: guide,
    isOnline,
    guessLeft: 0,
    gameOver: false,
    win: false,
  };
  rooms[roomId] = newRoom;
  emitRoom(state, roomId);
  return newRoom;
}

module.exports = {
  refreshRoom,
};
