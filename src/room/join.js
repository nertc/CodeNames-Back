const { ForbiddenError } = require("../errors/forbiddenError");
const { changeOnlineState } = require("./changeOnlineState");
const { createRoom } = require("./create");

async function joinRoom(state, roomId, userId) {
  const room = state.rooms[roomId];

  if (!room) {
    await joinEmptyRoom(state, roomId, userId);
  } else if (room.players.length === 1) {
    joinNotFullRoom(state, roomId, userId);
  } else {
    joinFullRoom(state, roomId, userId);
  }
}

async function joinEmptyRoom(state, roomId, userId) {
  const room = await createRoom(state, roomId);
  room.players.push(userId);
  changeOnlineState(state, roomId, userId, true);
}

function joinNotFullRoom(state, roomId, userId) {
  const room = state.rooms[roomId];
  room.players.push(userId);
  changeOnlineState(state, roomId, userId, true);
}

function joinFullRoom(state, roomId, userId) {
  const room = state.rooms[roomId];

  const offlinePlayerIndex = room.players.findIndex(
    (player) => !room.isOnline[player]
  );
  if (offlinePlayerIndex !== -1) {
    const offlinePlayer = room.players[offlinePlayerIndex];
    changeOnlineState(state, roomId, offlinePlayer, false);
    room.players[offlinePlayerIndex] = userId;
    changeOnlineState(state, roomId, userId, true);
    return;
  }

  throw new ForbiddenError("Room is full");
}

module.exports = {
  joinRoom,
};
