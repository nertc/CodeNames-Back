const { TEAMS } = require("../../teams/teams");
const { validateRoomId } = require("../validate");

function showEnemy(state, roomId) {
  validateRoomId(state, roomId);

  const room = state.rooms[roomId];
  const enemies = room.words
    .map((word, index) => ({
      ...word,
      index,
    }))
    .filter((word) => !word.active && word.team === TEAMS.ENEMY);
  const enemy = Math.floor(state.random() * enemies.length);
  const enemyIndex = enemies[enemy].index;
  room.words[enemyIndex].active = true;

  return enemyIndex;
}

module.exports = {
  showEnemy,
};
