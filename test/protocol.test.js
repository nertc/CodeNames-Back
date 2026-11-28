const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { test } = require("node:test");
const { makeBoard, startServer } = require("./helpers");

const timeout = { timeout: 8000 };

function startGame(t, options = {}) {
  return startServer(t, { random: () => 0, generateBoard: () => makeBoard(), ...options });
}

async function connect(backend, options) {
  const client = backend.connect(options);
  client.userId = (await client.next()).userId;
  return client;
}

async function join(client, roomId) {
  client.send({ roomId });
  return client.next();
}

async function post(backend, path, userId, payload = {}) {
  const headers = { ...payload.headers };
  if (userId !== undefined) headers.userid = userId;
  if (Object.hasOwn(payload, "json")) headers["Content-Type"] = "application/json";
  const body = Object.hasOwn(payload, "json") ? JSON.stringify(payload.json) : payload.raw;
  const response = await fetch(backend.url + path, { method: "POST", headers, body });
  const text = await response.text();
  const mime = response.headers.get("content-type");
  return {
    status: response.status,
    body: mime?.startsWith("application/json") ? JSON.parse(text) : text,
    mime,
  };
}

async function assertError(response, status, message) {
  const result = await response;
  assert.equal(result.status, status);
  assert.match(result.mime, /^text\/plain/);
  if (message) assert.equal(result.body, message);
}

test("invalid WebSocket messages leave the connection usable", timeout, async (t) => {
  const backend = await startGame(t);
  const client = await connect(backend);
  for (const [frame, error] of [
    ["{", "Malformed JSON"],
    ["null", "Join message must be a JSON object"],
    ["[]", "Join message must be a JSON object"],
    ['"room"', "Join message must be a JSON object"],
    ["42", "Join message must be a JSON object"],
    ["true", "Join message must be a JSON object"],
    ["{}", "Room ID must be a finite number"],
    ['{"roomId":null}', "Room ID must be a finite number"],
    ['{"roomId":[]}', "Room ID must be a finite number"],
    ['{"roomId":"12"}', "Room ID must be a finite number"],
    ['{"roomId":1e999}', "Room ID must be a finite number"],
    [Buffer.from('{"roomId":12}'), "Binary messages are unsupported"],
  ]) {
    client.ws.send(frame);
    assert.equal(await client.next(), error);
  }
  assert.equal(Object.keys(backend.state.rooms).length, 0);
  assert.equal((await join(client, -2.5)).words.length, 20);
  assert.equal(await join(client, -2.5), "RoomId is not different");
  assert.equal((await post(backend, "/room/-2.5/keys", client.userId, {
    json: { word: "bridge", count: 1 },
  })).status, 200);
});

test("the payload limit closes only the offending socket with code 1009", timeout, async (t) => {
  const backend = await startGame(t);
  const client = await connect(backend);
  const closed = once(client.ws, "close");
  client.send({ roomId: 11, padding: " ".repeat(1024) });
  assert.equal((await closed)[0], 1009);

  const next = await connect(backend);
  assert.equal((await join(next, 11)).words.length, 20);
});

test("full-room rejection keeps the old subscription and offline seats can be replaced", timeout, async (t) => {
  const backend = await startGame(t);
  const first = await connect(backend);
  const second = await connect(backend);
  const third = await connect(backend);
  assert.equal((await join(first, 1)).guide, true);
  assert.equal((await join(second, 1)).guide, false);
  assert.equal((await join(third, 2)).guide, true);
  assert.equal(await join(third, 1), "Room is full");
  assert.equal(backend.state.roomUpdate$.listenerCount(2), 1);
  assert.deepEqual(backend.state.rooms[1].players, [first.userId, second.userId]);

  await first.disconnect();
  assert.equal(backend.state.roomUpdate$.listenerCount(1), 1);
  assert.equal(backend.state.users.has(first.userId), false);
  await assertError(post(backend, "/room/1/refresh", first.userId), 401);
  await assertError(post(backend, "/room/1/refresh", third.userId), 401);

  assert.equal((await join(third, 1)).guide, true);
  assert.deepEqual(backend.state.rooms[1].players, [third.userId, second.userId]);
  assert.equal(backend.state.rooms[2], undefined);
  assert.equal(backend.state.roomUpdate$.listenerCount(2), 0);
  await second.disconnect();
  await third.disconnect();
  assert.equal(backend.state.rooms[1], undefined);
  assert.equal(backend.state.roomUpdate$.listenerCount(1), 0);
});

test("room generation failures allow retry and an unjoined disconnect cleans up", timeout, async (t) => {
  const errors = [];
  let attempts = 0;
  const backend = await startGame(t, {
    logger: { error: (err) => errors.push(err) },
    generateBoard() {
      if (++attempts === 1) throw new Error("internal board failure");
      return makeBoard();
    },
  });
  const client = await connect(backend);
  assert.equal(await join(client, 4), "500 Internal Server Error");
  assert.equal(errors[0].message, "internal board failure");
  assert.equal(backend.state.pendingRooms.size, 0);
  assert.equal((await join(client, 4)).words.length, 20);

  const idle = await connect(backend);
  await idle.disconnect();
  assert.equal(backend.state.users.has(idle.userId), false);
  assert.equal(backend.state.roomUpdate$.listenerCount(4), 1);
});

test("disconnect during an in-flight join releases the pending room without a subscription", timeout, async (t) => {
  const generation = Promise.withResolvers();
  const started = Promise.withResolvers();
  const backend = await startGame(t, {
    generateBoard() {
      started.resolve();
      return generation.promise;
    },
  });
  const client = await connect(backend);
  client.send({ roomId: 11 });
  await started.promise;
  const creating = backend.state.pendingRooms.get(11);
  assert.equal(await join(client, 12), "Source is already joining a room");
  await client.disconnect();
  generation.resolve(makeBoard());
  await creating;

  assert.equal(backend.state.users.has(client.userId), false);
  assert.equal(backend.state.rooms[11], undefined);
  assert.equal(backend.state.pendingRooms.size, 0);
  assert.equal(backend.state.roomUpdate$.listenerCount(11), 0);
  const second = await connect(backend);
  assert.equal((await join(second, 11)).words.length, 20);
});

test("heartbeat removes an unresponsive connection and its resources", timeout, async (t) => {
  const backend = await startGame(t, { heartbeatMs: 50 });
  const client = await connect(backend, { autoPong: false });
  assert.equal((await join(client, 4)).words.length, 20);
  const peer = await client.peer;
  await once(peer, "close");

  assert.equal(backend.state.users.size, 0);
  assert.equal(backend.state.rooms[4], undefined);
  assert.equal(backend.state.roomUpdate$.listenerCount(4), 0);
  assert.equal(backend.wss.clients.size, 0);
});

test("HTTP actions reject malformed inputs, wrong roles and wrong turns without changing state", timeout, async (t) => {
  const backend = await startGame(t);
  const guide = await connect(backend);
  const guesser = await connect(backend);
  await join(guide, 7);
  await join(guesser, 7);

  const keyPath = "/room/7/keys";
  const guessPath = "/room/7/guess";
  const validKey = { json: { word: "bridge", count: 2 } };
  const beforeClue = structuredClone(backend.state.rooms[7]);
  for (const userId of [undefined, "not-a-uuid", randomUUID()]) {
    await assertError(post(backend, keyPath, userId, validKey), 401);
  }
  await assertError(post(backend, "/room/9/keys", guide.userId, validKey), 404, "Room not found");
  for (const roomId of ["hello", "07", "7.0", "1e999", "%ZZ"]) {
    await assertError(post(backend, `/room/${roomId}/keys`, guide.userId, validKey), 400);
  }
  await assertError(post(backend, "/missing", guide.userId), 404);
  await assertError(post(backend, keyPath, guesser.userId, validKey), 403, "Source is not a guide");
  await assertError(post(backend, guessPath, guide.userId, { json: { wordIndex: 7 } }), 403, "Source is not a guesser");
  await assertError(post(backend, guessPath, guesser.userId, { json: { wordIndex: 7 } }), 403, "Not source's turn");
  await assertError(post(backend, "/room/7/endturn", guesser.userId), 403, "Not source's turn");

  for (const payload of [
    {},
    { raw: "not json" },
    { raw: "{", headers: { "Content-Type": "application/json" } },
    { json: [] },
    { json: null },
    { json: {} },
    { json: { count: 1 } },
    { json: { word: " ", count: 1 } },
    { json: { word: 2, count: 1 } },
    { json: { word: "bridge" } },
    ...[null, "2", 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1].map((count) => ({
      json: { word: "bridge", count },
    })),
    { raw: '{"word":"bridge","count":1e999}', headers: { "Content-Type": "application/json" } },
  ]) {
    await assertError(post(backend, keyPath, guide.userId, payload), 400);
    assert.deepEqual(backend.state.rooms[7], beforeClue);
  }
  await assertError(post(backend, keyPath, guide.userId, {
    json: { word: "x".repeat(105000), count: 1 },
  }), 413);

  assert.equal((await post(backend, keyPath, guide.userId, validKey)).status, 200);
  const beforeGuess = structuredClone(backend.state.rooms[7]);
  await assertError(post(backend, keyPath, guide.userId, validKey), 403, "Not source's turn");
  for (const payload of [
    {},
    { json: [] },
    { json: {} },
    ...[-1, 0.5, "7", 20, null, {}].map((wordIndex) => ({ json: { wordIndex } })),
  ]) {
    await assertError(post(backend, guessPath, guesser.userId, payload), 400);
    assert.deepEqual(backend.state.rooms[7], beforeGuess);
  }
});

test("HTTP actions broadcast role-specific views through guessing, end turn and refresh", timeout, async (t) => {
  let generation = 0;
  const backend = await startGame(t, { generateBoard: () => makeBoard(`BOARD-${++generation}`) });
  const guide = await connect(backend);
  const guesser = await connect(backend);
  const guideBoard = await join(guide, 42);
  const guesserBoard = await join(guesser, 42);
  assert.ok(guideBoard.words.every((word) => "team" in word));
  assert.ok(guesserBoard.words.every((word) => !("team" in word)));

  const action = (name, client, json) =>
    post(backend, `/room/42/${name}`, client.userId, json ? { json } : {});
  const update = () => Promise.all([guide.next(), guesser.next()]);
  const key = { word: "bridge", count: 1 };
  assert.deepEqual(await action("keys", guide, key), { status: 200, body: "", mime: null });
  let [guideView, guesserView] = await update();
  assert.equal(guideView.isActivePlayer, false);
  assert.equal(guesserView.isActivePlayer, true);
  assert.deepEqual(guesserView.currentKey, key);

  assert.deepEqual((await action("guess", guesser, { wordIndex: 7 })).body,
    { team: "teammate", isActivePlayer: true });
  [guideView, guesserView] = await update();
  assert.deepEqual(guesserView.words[7], guideView.words[7]);
  assert.equal(guesserView.words[7].active, true);
  assert.ok(guesserView.words.every((word) => ("team" in word) === word.active));
  await assertError(action("guess", guesser, { wordIndex: 7 }), 400, "Word is already active");

  assert.deepEqual((await action("guess", guesser, { wordIndex: 8 })).body,
    { team: "teammate", isActivePlayer: false, enemyIndex: 0 });
  [guideView, guesserView] = await update();
  assert.equal(guideView.isActivePlayer, true);
  assert.equal(guesserView.isActivePlayer, false);
  assert.equal(guesserView.words[0].team, "enemy");

  await action("keys", guide, key);
  await update();
  assert.deepEqual((await action("endturn", guesser)).body, { enemyIndex: 1 });
  await update();
  assert.equal((await action("refresh", guesser)).status, 200);
  [guideView, guesserView] = await update();
  assert.equal(guideView.guide, false);
  assert.equal(guesserView.guide, true);
  assert.equal(guesserView.isActivePlayer, true);
  assert.deepEqual(guesserView.currentKey, {});
  assert.ok(guesserView.words.every((word) => "team" in word && !word.active && word.word.startsWith("BOARD-2")));
  assert.ok(guideView.words.every((word) => !("team" in word)));
});

test("an internal HTTP failure stays a generic 500 and refresh can retry", timeout, async (t) => {
  const errors = [];
  let generation = 0;
  const backend = await startGame(t, {
    logger: { error: (err) => errors.push(err) },
    generateBoard() {
      if (++generation === 2) throw new Error("private board diagnostics");
      return makeBoard();
    },
  });
  const client = await connect(backend);
  await join(client, 5);
  const before = structuredClone(backend.state.rooms[5]);
  await assertError(post(backend, "/room/5/refresh", client.userId), 500, "500 Internal Server Error");
  assert.equal(errors[0].message, "private board diagnostics");
  assert.deepEqual(backend.state.rooms[5], before);
  assert.equal((await post(backend, "/room/5/refresh", client.userId)).status, 200);
  assert.equal((await client.next()).guide, false);
});
