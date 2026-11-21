const { emitRoom } = require("../emitRoom");
const { validateTurn } = require("../validate");
const { changeTurn } = require("./changeTurn");
const { checkGameOver } = require("./checkGameOver");
const { showEnemy } = require("./showEnemy");

function endTurn(state, roomId, userId) {
  validateTurn(state, roomId, userId, false);

  const enemyIndex = showEnemy(state, roomId);
  checkGameOver(state, roomId);
  changeTurn(state, roomId);
  emitRoom(state, roomId);

  return {
    enemyIndex,
  };
}

module.exports = {
  endTurn,
};
