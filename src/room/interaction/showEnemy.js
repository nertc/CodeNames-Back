const { TEAMS } = require("../../teams/teams");

function showEnemy(room, random) {
  const enemies = room.words
    .map((word, index) => ({
      ...word,
      index,
    }))
    .filter((word) => !word.active && word.team === TEAMS.ENEMY);
  const enemy = Math.floor(random() * enemies.length);
  const enemyIndex = enemies[enemy].index;
  room.words[enemyIndex].active = true;

  return enemyIndex;
}

module.exports = {
  showEnemy,
};
