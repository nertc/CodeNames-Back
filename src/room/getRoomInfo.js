const { validateUserId } = require("./validate");

function getRoomInfo(state, roomId, userId) {
  const room = validateUserId(state, roomId, userId);
  const guide = room.players[room.guide] === userId;
  return {
    guide,
    words: room.words.map(({ word, team, active }) =>
      guide || active ? { word, team, active } : { word, active }
    ),
    currentKey: { ...room.currentKey },
    isActivePlayer: !room.gameOver && room.players[room.activePlayer] === userId,
    gameOver: room.gameOver,
    win: room.win,
  };
}

module.exports = {
  getRoomInfo,
};
