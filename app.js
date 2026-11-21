const express = require("express");
const http = require("node:http");
const WebSocket = require("ws");
const cors = require("cors");
const { generateUserId } = require("./src/userId/generate");
const { leaveRoom } = require("./src/room/leave");
const { joinRoom } = require("./src/room/join");
const { getRoomInfo } = require("./src/room/getRoomInfo");
const { updateKeys } = require("./src/room/interaction/updateKeys");
const { guessWord } = require("./src/room/interaction/guessWord");
const { endTurn } = require("./src/room/interaction/endTurn");
const { refreshRoom } = require("./src/room/refresh");
const { createRoomState } = require("./src/room/rooms");
const { isRecord, validateRoomId } = require("./src/room/validate");
const { HTTPError } = require("./src/errors/httpError");
const { InternalServerError } = require("./src/errors/internalServerError");
const { BadRequestError } = require("./src/errors/badRequestError");
const { ForbiddenError } = require("./src/errors/forbiddenError");
const { NotFoundError } = require("./src/errors/notFoundError");

function parseJoinMessage(data, isBinary) {
  if (isBinary) throw new BadRequestError("Binary messages are unsupported");
  let message;
  try {
    message = JSON.parse(data.toString());
  } catch {
    throw new BadRequestError("Malformed JSON");
  }
  if (!isRecord(message)) throw new BadRequestError("Join message must be a JSON object");
  return validateRoomId(message.roomId);
}

function parseRoomParam(value) {
  const roomId = validateRoomId(Number(value));
  if (String(roomId) !== value) {
    throw new BadRequestError("Room ID must use its canonical numeric form");
  }
  return roomId;
}

function requireObject(body) {
  if (!isRecord(body)) throw new BadRequestError("Request body must be a JSON object");
  return body;
}

function createServer({ heartbeatMs = 10000, logger = console, ...roomOptions } = {}) {
  const state = createRoomState(roomOptions);
  const { roomUpdate$, users } = state;
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocket.Server({ server, maxPayload: 1024 });

  function getError(err) {
    if (err instanceof HTTPError) return err;
    logger.error(err);
    return new InternalServerError();
  }

  app.use(cors({ origin: true }));
  app.use(express.json());
  app.get("/", (req, res) => {
    res.redirect("https://github.com/nertc/CodeNames-Back");
  });

  wss.on("connection", (ws) => {
    let roomId = null;
    let joining = false;
    let alive = true;
    const userId = generateUserId(users);

    function send(value) {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify(value), (err) => {
        if (err && ws.readyState === WebSocket.OPEN) ws.terminate();
      });
    }

    function sendRoomInfo() {
      if (ws.readyState !== WebSocket.OPEN) return;
      try {
        send(getRoomInfo(state, roomId, userId));
      } catch (err) {
        send(getError(err).message);
      }
    }

    function unsubscribe() {
      if (roomId === null) return;
      roomUpdate$.off(roomId, sendRoomInfo);
      leaveRoom(state, roomId, userId);
      roomId = null;
    }

    const heartbeat = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (!alive) {
        ws.terminate();
        return;
      }
      alive = false;
      ws.ping();
    }, heartbeatMs);

    ws.on("pong", () => { alive = true; });
    ws.on("error", () => {
      if (ws.readyState === WebSocket.OPEN) ws.terminate();
    });
    ws.once("close", () => {
      clearInterval(heartbeat);
      users.delete(userId);
      unsubscribe();
    });

    ws.on("message", async (data, isBinary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      try {
        const nextRoomId = parseJoinMessage(data, isBinary);
        if (joining) throw new ForbiddenError("Source is already joining a room");
        if (roomId === nextRoomId) throw new BadRequestError("RoomId is not different");

        joining = true;
        try {
          await joinRoom(state, nextRoomId, userId);
          if (ws.readyState !== WebSocket.OPEN) {
            leaveRoom(state, nextRoomId, userId);
            return;
          }
          unsubscribe();
          roomId = nextRoomId;
          roomUpdate$.on(roomId, sendRoomInfo);
          sendRoomInfo();
        } finally {
          joining = false;
        }
      } catch (err) {
        send(getError(err).message);
      }
    });

    send({ userId });
  });

  function roomAction(action) {
    return async (req, res, next) => {
      try {
        const roomId = parseRoomParam(req.params.roomId);
        const result = await action(roomId, req.headers.userid, req.body);
        if (result === undefined) res.end();
        else res.json(result);
      } catch (err) {
        next(err);
      }
    };
  }

  app.post("/room/:roomId/keys", roomAction((roomId, userId, body) =>
    updateKeys(state, roomId, userId, requireObject(body))
  ));

  app.post("/room/:roomId/guess", roomAction((roomId, userId, body) =>
    guessWord(state, roomId, userId, requireObject(body).wordIndex)
  ));

  app.post("/room/:roomId/endturn", roomAction((roomId, userId) =>
    endTurn(state, roomId, userId)
  ));

  app.post("/room/:roomId/refresh", roomAction((roomId, userId) =>
    refreshRoom(state, roomId, userId)
  ));

  app.use((req, res, next) => next(new NotFoundError()));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    switch (err.type) {
      case "entity.parse.failed":
      case "request.aborted":
      case "request.size.invalid":
        err = new BadRequestError("Invalid JSON request body");
        break;
      case "entity.too.large":
        err = new HTTPError("Request body is too large", 413);
        break;
      case "charset.unsupported":
      case "encoding.unsupported":
        err = new HTTPError("Unsupported request encoding", 415);
        break;
      default:
        if (err instanceof URIError && err.status === 400) {
          err = new BadRequestError("Invalid URL encoding");
        }
    }
    const publicError = getError(err);
    res.status(publicError.status).type("text").send(publicError.message);
  });

  let closing;
  function close() {
    if (!closing) {
      const httpClosed = new Promise((resolve) => {
        if (server.listening) server.close(resolve);
        else resolve();
      });
      const socketsClosed = new Promise((resolve) => wss.close(resolve));
      for (const ws of wss.clients) ws.terminate();
      closing = Promise.all([httpClosed, socketsClosed]);
    }
    return closing;
  }

  return { server, wss, state, close };
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  const { server } = createServer();
  server.listen(port, () => {
    console.log(`CodeNames app listening on http://localhost:${server.address().port}`);
  });
}

module.exports = { createServer };
