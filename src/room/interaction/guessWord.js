const { TEAMS } = require("../../teams/teams");
const { emitRoom } = require("../emitRoom");
const { validateWord } = require("../validate");
const { changeTurn } = require("./changeTurn");
const { checkGameOver } = require("./checkGameOver");
const { showEnemy } = require("./showEnemy");

function guessWord(state, roomId, userId, wordIndex) {
  const room = validateWord(state, roomId, userId, wordIndex);
  const word = room.words[wordIndex];
  word.active = true;
  room.guessLeft--;

  const gameOver = checkGameOver(room);
  if (gameOver || (word.team === TEAMS.TEAMMATE && room.guessLeft > 0)) {
    emitRoom(state, roomId);
    return {
      team: word.team,
      isActivePlayer: !gameOver,
    };
  }

  const enemyIndex = showEnemy(room, state.random);
  if (!checkGameOver(room)) changeTurn(room);
  emitRoom(state, roomId);
  return {
    team: word.team,
    isActivePlayer: false,
    enemyIndex,
  };
}

module.exports = {
  guessWord,
};
