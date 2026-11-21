const { emitRoom } = require("../emitRoom");
const { validateTurn } = require("../validate");
const { changeTurn } = require("./changeTurn");
const { checkGameOver } = require("./checkGameOver");
const { showEnemy } = require("./showEnemy");

function endTurn(state, roomId, userId) {
  const room = validateTurn(state, roomId, userId, false);
  const enemyIndex = showEnemy(room, state.random);
  if (!checkGameOver(room)) changeTurn(room);
  emitRoom(state, roomId);

  return {
    enemyIndex,
  };
}

module.exports = {
  endTurn,
};
