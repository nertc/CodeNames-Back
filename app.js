const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const cors = require("cors");
const { generateUserId } = require("./src/userId/generate");
const { leaveRoom } = require("./src/room/leave");
const { joinRoom } = require("./src/room/join");
const { getRoomInfo } = require("./src/room/getRoomInfo");
const { updateKeys } = require("./src/room/interaction/updateKeys");
const { guessWord } = require("./src/room/interaction/guessWord");
const { refreshRoom } = require("./src/room/refresh");
const { createRoomState } = require("./src/room/rooms");
const { HTTPError } = require("./src/errors/httpError");
const { InternalServerError } = require("./src/errors/internalServerError");
const { BadRequestError } = require("./src/errors/badRequestError");
const { endTurn } = require("./src/room/interaction/endTurn");
const { ForbiddenError } = require("./src/errors/forbiddenError");

function createServer(options) {
  const state = createRoomState(options);
  const { roomUpdate$ } = state;
  const users = new Set();
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocket.Server({ server });
  const corsPass = (req, callback) => {
    const corsPassOptions = {
      origin: true,
    };
    callback(null, corsPassOptions);
  };

  app.use(express.json());
  app.use(cors(corsPass));

  app.get("/", (req, res) => {
    res.redirect("https://github.com/nertc/CodeNames-Back");
  });

  wss.on("connection", (ws) => {
    let roomId = null;
    let isJoining = false;
    const userId = generateUserId(users);
    const ping = setInterval(() => ws.ping(), 10000);

    const sendRoomInfo = () => {
      ws.send(JSON.stringify(getRoomInfo(state, roomId, userId)));
    };
    const sendError = (err) => {
      ws.send(JSON.stringify(getError(err).message));
    };

    ws.on("message", (data, isBinary) => {
      const newRoomId = JSON.parse(isBinary ? data : data.toString()).roomId;

      // Checking
      if (isJoining) {
        sendError(new ForbiddenError("Source is already joining a room"));
        return;
      }
      if (typeof newRoomId !== "number") {
        sendError(new BadRequestError("RoomId is NaN"));
        return;
      }
      if (roomId === newRoomId) {
        sendError(new BadRequestError("RoomId is not different"));
        return;
      }
      isJoining = true;

      // Leave
      if (typeof roomId === "number") {
        roomUpdate$.off(roomId, sendRoomInfo);
        leaveRoom(state, roomId, userId);
        roomId = null;
      }

      // Join
      joinRoom(state, newRoomId, userId)
        .then(() => {
          roomUpdate$.on(newRoomId, sendRoomInfo);
          roomId = newRoomId;
          sendRoomInfo();
        })
        .catch(sendError)
        .then(() => {
          isJoining = false;
        });
    });

    ws.on("close", () => {
      clearInterval(ping);
      if (roomId !== null) {
        roomUpdate$.off(roomId, sendRoomInfo);
        leaveRoom(state, roomId, userId);
        users.delete(userId);
      }
    });

    ws.send(
      JSON.stringify({
        userId,
      })
    );
  });

  app.post("/room/:roomId/keys", (req, res, next) => {
    const roomId = req.params.roomId;
    const { userid: userId } = req.headers;
    const { word, count } = req.body;
    try {
      updateKeys(state, roomId, userId, { word, count });
      res.send();
    } catch (err) {
      next(err);
    }
  });

  app.post("/room/:roomId/guess", (req, res, next) => {
    const { roomId } = req.params;
    const { userid: userId } = req.headers;
    const { wordIndex } = req.body;
    try {
      const guess = guessWord(state, roomId, userId, wordIndex);
      res.json(guess);
    } catch (err) {
      next(err);
    }
  });

  app.post("/room/:roomId/endturn", (req, res, next) => {
    const { roomId } = req.params;
    const { userid: userId } = req.headers;
    try {
      const enemyIndex = endTurn(state, roomId, userId);
      res.json(enemyIndex);
    } catch (err) {
      next(err);
    }
  });

  app.post("/room/:roomId/refresh", (req, res, next) => {
    const { roomId } = req.params;
    const { userid: userId } = req.headers;
    refreshRoom(state, roomId, userId)
      .then(() => res.send())
      .catch((err) => next(err));
  });

  function getError(err) {
    if (!(err instanceof HTTPError)) {
      console.error(err);
      err = new InternalServerError();
    }
    return err;
  }

  app.use((err, req, res, next) => {
    err = getError(err);
    res.status(err.status).send(err.message);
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

  return { server, wss, state, users, close };
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  const { server } = createServer();
  server.listen(port, () => {
    console.log(`CodeNames app listening on http://localhost:${server.address().port}`);
  });
}

module.exports = { createServer };
