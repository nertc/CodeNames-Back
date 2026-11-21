const { BadRequestError } = require("../errors/badRequestError");
const { ForbiddenError } = require("../errors/forbiddenError");
const { NotAuthorizedError } = require("../errors/notAuthorizedError");
const { NotFoundError } = require("../errors/notFoundError");

function validateRoomId({ rooms }, roomId) {
  const room = rooms[roomId];

  if (!room) {
    throw new NotFoundError("Room not found");
  }
}

function validateUserId(state, roomId, userId) {
  validateRoomId(state, roomId);

  const room = state.rooms[roomId];

  if (!room.players.includes(userId)) {
    throw new NotAuthorizedError();
  }
}

function validateTurn(state, roomId, userId, guide) {
  validateUserId(state, roomId, userId);

  const room = state.rooms[roomId];

  if (room.gameOver) {
    throw new ForbiddenError("Game is over");
  }

  const permissionId = room.players[(room.guide + (guide ? 0 : 1)) % 2];
  if (userId !== permissionId) {
    throw new ForbiddenError(`Source is not a ${guide ? "guide" : "guesser"}`);
  }

  const turnId = room.players[room.activePlayer];
  if (userId !== turnId) {
    throw new ForbiddenError("Not source's turn");
  }
}

function validateKeys(state, roomId, userId, keys) {
  validateTurn(state, roomId, userId, true);

  if (keys.count <= 0) {
    throw new BadRequestError("Key count is zero");
  }
}

function validateWord(state, roomId, userId, wordIndex) {
  validateTurn(state, roomId, userId, false);

  const room = state.rooms[roomId];
  if (room.words.length <= wordIndex || wordIndex < 0) {
    throw new BadRequestError("Word not found");
  }
  if (room.words[wordIndex].active) {
    throw new BadRequestError("Word is already active");
  }
}

module.exports = {
  validateRoomId,
  validateUserId,
  validateTurn,
  validateKeys,
  validateWord,
};
