const { ForbiddenError } = require("../errors/forbiddenError");
const { NotFoundError } = require("../errors/notFoundError");
const { createRound } = require("./create");
const { emitRoom } = require("./emitRoom");
const { validateUserId } = require("./validate");

async function refreshRoom(state, roomId, userId) {
  const room = validateUserId(state, roomId, userId);
  if (room.refreshing) {
    throw new ForbiddenError("Room is already refreshing");
  }

  room.refreshing = true;
  try {
    const words = await state.generateBoard();
    if (state.rooms[roomId] !== room) throw new NotFoundError("Room not found");
    validateUserId(state, roomId, userId);
    Object.assign(room, createRound(1 - room.guide, words));
  } finally {
    delete room.refreshing;
  }
  emitRoom(state, roomId);
}

module.exports = { refreshRoom };
