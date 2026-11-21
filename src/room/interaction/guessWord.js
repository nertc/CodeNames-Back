const { TEAMS } = require("../../teams/teams");
const { emitRoom } = require("../emitRoom");
const { validateWord } = require("../validate");
const { changeTurn } = require("./changeTurn");
const { checkGameOver } = require("./checkGameOver");
const { showEnemy } = require("./showEnemy");

function guessWord(state, roomId, userId, wordIndex) {
  validateWord(state, roomId, userId, wordIndex);

  const room = state.rooms[roomId];
  room.words[wordIndex].active = true;
  room.guessLeft--;

  if (
    checkGameOver(state, roomId) ||
    (room.words[wordIndex].team === TEAMS.TEAMMATE && room.guessLeft > 0)
  ) {
    emitRoom(state, roomId);
    return {
      team: room.words[wordIndex].team,
      isActivePlayer: true,
    };
  }

  const enemyIndex = showEnemy(state, roomId);

  checkGameOver(state, roomId);
  changeTurn(state, roomId);
  emitRoom(state, roomId);
  return {
    team: room.words[wordIndex].team,
    isActivePlayer: false,
    enemyIndex,
  };
}

module.exports = {
  guessWord,
};
