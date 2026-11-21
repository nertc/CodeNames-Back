const { BadRequestError } = require("../errors/badRequestError");
const { ForbiddenError } = require("../errors/forbiddenError");
const { NotAuthorizedError } = require("../errors/notAuthorizedError");
const { NotFoundError } = require("../errors/notFoundError");

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateRoomId(roomId) {
  if (!Number.isFinite(roomId)) throw new BadRequestError("Room ID must be a finite number");
  return roomId;
}

function validateUserId({ rooms }, roomId, userId) {
  validateRoomId(roomId);
  const room = rooms[roomId];
  if (!room) throw new NotFoundError("Room not found");
  if (typeof userId !== "string" || !UUID_V4.test(userId) || !room.isOnline.has(userId)) {
    throw new NotAuthorizedError();
  }
  return room;
}

function validateTurn(state, roomId, userId, guide) {
  const room = validateUserId(state, roomId, userId);
  if (room.refreshing) throw new ForbiddenError("Room is already refreshing");
  if (room.gameOver) throw new ForbiddenError("Game is over");

  const permissionId = room.players[(room.guide + (guide ? 0 : 1)) % 2];
  if (userId !== permissionId) {
    throw new ForbiddenError(`Source is not a ${guide ? "guide" : "guesser"}`);
  }
  if (userId !== room.players[room.activePlayer]) {
    throw new ForbiddenError("Not source's turn");
  }
  return room;
}

function validateKeys(state, roomId, userId, keys) {
  const room = validateTurn(state, roomId, userId, true);
  if (!isRecord(keys) || typeof keys.word !== "string" || !keys.word.trim()) {
    throw new BadRequestError("Clue word must be a nonempty string");
  }
  if (!Number.isSafeInteger(keys.count) || keys.count < 1) {
    throw new BadRequestError("Clue count must be a positive safe integer");
  }
  return room;
}

function validateWord(state, roomId, userId, wordIndex) {
  const room = validateTurn(state, roomId, userId, false);
  if (!Number.isInteger(wordIndex) || wordIndex < 0 || wordIndex >= room.words.length) {
    throw new BadRequestError("Word index must be an integer within the board");
  }
  if (room.words[wordIndex].active) throw new BadRequestError("Word is already active");
  return room;
}

module.exports = { isRecord, validateRoomId, validateUserId, validateTurn, validateKeys, validateWord };
