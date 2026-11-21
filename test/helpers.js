const { once, on } = require("node:events");
const WebSocket = require("ws");
const { createServer } = require("../app");
const { TEAMS_ARRANGEMENT } = require("../src/teams/teams");

function makeBoard(prefix = "WORD") {
  return Object.entries(TEAMS_ARRANGEMENT).flatMap(([team, count]) =>
    Array.from({ length: count }, (_, index) => ({
      word: `${prefix}-${team}-${index}`,
      team,
      active: false,
    }))
  );
}

async function startServer(t, options) {
  const backend = createServer(options);
  t.after(() => backend.close());
  backend.server.listen(0, "127.0.0.1");
  await once(backend.server, "listening");
  const address = `127.0.0.1:${backend.server.address().port}`;

  function connect(socketOptions) {
    const ws = new WebSocket(`ws://${address}`, socketOptions);
    const messages = on(ws, "message", { close: ["close"] });
    return {
      ws,
      async next() {
        const { value, done } = await messages.next();
        if (done) throw new Error("Socket closed while waiting for a message");
        return JSON.parse(value[0].toString());
      },
      send(data) {
        ws.send(JSON.stringify(data));
      },
      async disconnect() {
        const closed = once(ws, "close");
        ws.close();
        await closed;
      },
    };
  }

  return { ...backend, connect, url: `http://${address}` };
}

module.exports = { makeBoard, startServer };
