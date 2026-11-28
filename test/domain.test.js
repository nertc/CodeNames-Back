const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createRoomState } = require("../src/room/rooms");
const { generateUserId } = require("../src/userId/generate");
const { joinRoom } = require("../src/room/join");
const { leaveRoom } = require("../src/room/leave");
const { refreshRoom } = require("../src/room/refresh");
const { getRoomInfo } = require("../src/room/getRoomInfo");
const { updateKeys } = require("../src/room/interaction/updateKeys");
const { guessWord } = require("../src/room/interaction/guessWord");
const { endTurn } = require("../src/room/interaction/endTurn");
const { makeBoard } = require("./helpers");

function setup(generateBoard = makeBoard) {
  const state = createRoomState({ generateBoard: () => generateBoard(), random: () => 0 });
  const guide = generateUserId(state.users);
  const guesser = generateUserId(state.users);
  return { state, guide, guesser };
}

test("overlapping joins generate one board and keep both players", async () => {
  const board = Promise.withResolvers();
  let generations = 0;
  const { state, guide, guesser } = setup(() => {
    generations++;
    return board.promise;
  });
  const joins = [joinRoom(state, 1, guide), joinRoom(state, 1, guesser)];
  board.resolve(makeBoard());
  await Promise.all(joins);

  assert.equal(generations, 1);
  assert.deepEqual(state.rooms[1].players, [guide, guesser]);
});

test("refresh failure releases the lock and retry rotates roles with a clean board", async () => {
  let generation = 0;
  const { state, guide, guesser } = setup(() => {
    generation++;
    if (generation === 2) throw Error("board unavailable");
    return makeBoard(`BOARD-${generation}`);
  });
  await joinRoom(state, 1, guide);
  await joinRoom(state, 1, guesser);
  updateKeys(state, 1, guide, { word: "bridge", count: 2 });
  guessWord(state, 1, guesser, 7);
  const oldRoom = structuredClone(state.rooms[1]);

  await assert.rejects(refreshRoom(state, 1, guide), /board unavailable/);
  assert.deepEqual(state.rooms[1], oldRoom);
  await refreshRoom(state, 1, guide);
  const info = getRoomInfo(state, 1, guesser);
  assert.equal(info.guide, true);
  assert.equal(info.isActivePlayer, true);
  assert.equal(info.gameOver, false);
  assert.equal(info.win, false);
  assert.deepEqual(info.currentKey, {});
  assert.ok(info.words.every(({ word, active }) => word.startsWith("BOARD-3") && !active));
});

test("a pending refresh cannot modify a room recreated under the same ID", async () => {
  const refreshBoard = Promise.withResolvers();
  let generation = 0;
  const { state, guide, guesser } = setup(() => {
    generation++;
    return generation === 2 ? refreshBoard.promise : makeBoard(`BOARD-${generation}`);
  });
  await joinRoom(state, 1, guide);
  const pending = refreshRoom(state, 1, guide);
  const rejected = assert.rejects(pending, { status: 404 });
  leaveRoom(state, 1, guide);
  await joinRoom(state, 1, guesser);
  const replacement = state.rooms[1];

  refreshBoard.resolve(makeBoard("STALE"));
  await rejected;
  assert.equal(state.rooms[1], replacement);
  assert.deepEqual(replacement.players, [guesser]);
});

test("a bomb ends the game and rejects further actions without mutation", async () => {
  const { state, guide, guesser } = setup();
  await joinRoom(state, 1, guide);
  await joinRoom(state, 1, guesser);
  updateKeys(state, 1, guide, { word: "bridge", count: 1 });
  assert.deepEqual(guessWord(state, 1, guesser, 19), { team: "bomb", isActivePlayer: false });
  const finished = structuredClone(state.rooms[1]);
  assert.equal(getRoomInfo(state, 1, guesser).isActivePlayer, false);
  assert.equal(finished.gameOver, true);
  assert.equal(finished.win, false);
  for (const action of [
    () => guessWord(state, 1, guesser, 7),
    () => endTurn(state, 1, guesser),
    () => updateKeys(state, 1, guide, { word: "bridge", count: 1 }),
  ]) {
    assert.throws(action, { status: 403, message: "Game is over" });
    assert.deepEqual(state.rooms[1], finished);
  }
});

test("revealing all teammates wins immediately without revealing another enemy", async () => {
  const { state, guide, guesser } = setup();
  await joinRoom(state, 1, guide);
  await joinRoom(state, 1, guesser);
  updateKeys(state, 1, guide, { word: "bridge", count: 8 });
  for (let wordIndex = 7; wordIndex < 14; wordIndex++) {
    assert.deepEqual(guessWord(state, 1, guesser, wordIndex), {
      team: "teammate",
      isActivePlayer: true,
    });
  }
  assert.deepEqual(guessWord(state, 1, guesser, 14), {
    team: "teammate",
    isActivePlayer: false,
  });
  const info = getRoomInfo(state, 1, guesser);
  assert.equal(info.gameOver, true);
  assert.equal(info.win, true);
  assert.ok(info.words.slice(0, 7).every(({ active, team }) => !active && team === undefined));
});

test("the last revealed enemy ends the game, including via end turn", async () => {
  const { state, guide, guesser } = setup();
  await joinRoom(state, 1, guide);
  await joinRoom(state, 1, guesser);
  for (let enemyIndex = 0; enemyIndex < 7; enemyIndex++) {
    updateKeys(state, 1, guide, { word: "bridge", count: 1 });
    assert.deepEqual(endTurn(state, 1, guesser), { enemyIndex });
    assert.equal(getRoomInfo(state, 1, guide).gameOver, enemyIndex === 6);
  }
  const info = getRoomInfo(state, 1, guide);
  assert.equal(info.isActivePlayer, false);
  assert.equal(info.win, false);
});
