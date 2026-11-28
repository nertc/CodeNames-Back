const { TEAMS } = require("../../teams/teams");

function checkGameOver(room) {
  if (
    room.words.every((word) => word.team !== TEAMS.ENEMY || word.active) ||
    room.words.some((word) => word.team === TEAMS.BOMB && word.active)
  ) {
    room.gameOver = true;
    return true;
  }
  if (room.words.every((word) => word.team !== TEAMS.TEAMMATE || word.active)) {
    room.win = true;
    room.gameOver = true;
    return true;
  }
  return false;
}

module.exports = {
  checkGameOver,
};
