async function createRoom({ rooms, random, generateBoard }, roomId) {
  const guide = Math.floor(random() * 2);
  const words = await generateBoard();
  const room = {
    players: [],
    guide,
    words,
    currentKey: {},
    activePlayer: guide,
    isOnline: {},
    guessLeft: 0,
    gameOver: false,
    win: false,
  };
  rooms[roomId] = room;
  return room;
}

module.exports = {
  createRoom,
};
