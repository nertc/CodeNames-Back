const { BadRequestError } = require("../errors/badRequestError");
const { ForbiddenError } = require("../errors/forbiddenError");
const { NotAuthorizedError } = require("../errors/notAuthorizedError");
const { createRoom } = require("./create");
const { validateRoomId } = require("./validate");

async function joinRoom(state, roomId, userId) {
  validateRoomId(roomId);
  const { rooms, pendingRooms, users } = state;
  if (!users.has(userId)) throw new NotAuthorizedError();

  let room = rooms[roomId];
  if (!room) {
    if (!pendingRooms.has(roomId)) {
      const creation = createRoom(state).finally(() => pendingRooms.delete(roomId));
      pendingRooms.set(roomId, creation);
    }
    const newRoom = await pendingRooms.get(roomId);
    if (!users.has(userId)) throw new NotAuthorizedError();
    room = rooms[roomId] ?? newRoom;
  }

  if (room.isOnline.has(userId)) {
    throw new BadRequestError("RoomId is not different");
  }
  const index = room.players.length < 2
    ? room.players.length
    : room.players.findIndex((player) => !room.isOnline.has(player));
  if (index === -1) throw new ForbiddenError("Room is full");

  room.players[index] = userId;
  room.isOnline.add(userId);
  rooms[roomId] = room;
}

module.exports = { joinRoom };
