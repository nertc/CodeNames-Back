function changeTurn(room) {
  room.activePlayer = 1 - room.activePlayer;
}

module.exports = {
  changeTurn,
};
