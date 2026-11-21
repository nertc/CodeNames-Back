const assert = require("node:assert/strict");
const { test } = require("node:test");
const { startServer } = require("./helpers");
const { TEAMS_ARRANGEMENT } = require("../src/teams/teams");

test("a listening server serves the root redirect and generates a local board", { timeout: 5000 }, async (t) => {
  const backend = await startServer(t, { random: () => 0 });

  const root = await fetch(backend.url, { redirect: "manual" });
  assert.equal(root.status, 302);
  assert.equal(root.headers.get("location"), "https://github.com/nertc/CodeNames-Back");

  const client = backend.connect();
  assert.match((await client.next()).userId, /^[0-9a-f-]{36}$/);
  client.send({ roomId: 17 });
  const room = await client.next();
  assert.equal(room.guide, true);
  assert.equal(room.isActivePlayer, true);
  assert.equal(room.words.length, 20);
  assert.equal(new Set(room.words.map(({ word }) => word)).size, 20);
  assert.ok(room.words.every(({ active }) => active === false));
  const teams = {};
  for (const { team } of room.words) teams[team] = (teams[team] || 0) + 1;
  assert.deepEqual(teams, TEAMS_ARRANGEMENT);
});

test("servers keep rooms and subscriptions isolated and close with clients connected", { timeout: 5000 }, async (t) => {
  const first = await startServer(t, { random: () => 0 });
  const second = await startServer(t, { random: () => 0 });
  const client = first.connect();
  await client.next();
  client.send({ roomId: 17 });
  await client.next();

  assert.ok(first.state.rooms[17]);
  assert.equal(second.state.rooms[17], undefined);
  assert.equal(first.state.roomUpdate$.listenerCount(17), 1);
  assert.equal(second.state.roomUpdate$.listenerCount(17), 0);

  await first.close();
  assert.equal(first.server.listening, false);
  assert.equal(first.wss.clients.size, 0);
  assert.equal(first.state.roomUpdate$.listenerCount(17), 0);
  assert.equal(second.server.listening, true);
});
