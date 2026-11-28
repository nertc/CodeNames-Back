const { EventEmitter } = require("node:events");
const { generateWordTeamPair } = require("../shared/generateWordTeamPair");

function createRoomState({ random = Math.random, generateBoard = generateWordTeamPair } = {}) {
  return {
    rooms: Object.create(null),
    roomUpdate$: new EventEmitter(),
    random,
    generateBoard: () => generateBoard(random),
  };
}

module.exports = { createRoomState };
