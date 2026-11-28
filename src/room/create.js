function createRound(guide, words) {
  return {
    guide,
    words,
    currentKey: {},
    activePlayer: guide,
    guessLeft: 0,
    gameOver: false,
    win: false,
  };
}

async function createRoom({ random, generateBoard }) {
  const guide = Math.floor(random() * 2);
  return {
    ...createRound(guide, await generateBoard()),
    players: [],
    isOnline: new Set(),
  };
}

module.exports = { createRoom, createRound };
