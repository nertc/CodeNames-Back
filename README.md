# CodeNames Back

This is an earlier portfolio project maintained as a small JavaScript backend for a two-player CodeNames game. One player gives clues and the other guesses words on a shared 20-word board. The board contains eight teammates, seven enemies, four neutral words, and one bomb. Players can start a new round in the same room and swap roles.

Express handles HTTP actions, and `ws` sends individual room views over WebSocket. The game logic in `src/room/` tracks roles, turns, and round results in memory. Boards are drawn from the checked-in `wordlist.txt`. Running the game requires no external word service.

## Run locally

Use Node.js 24 LTS and npm 11. If you use a version manager that reads `.nvmrc`, it selects Node 24.

```sh
npm ci
npm run check
npm test
npm start
```

The HTTP and WebSocket servers share port 3000 by default. Set `PORT` in the process environment to use another TCP port. The app does not automatically load `.env` files. The WebSocket URL for the walkthrough is `ws://127.0.0.1:3000`. An HTTP `GET /` redirects to the repository.

## Two-client walkthrough

1. Start the server with `npm start`. Open two more terminals at the project root and run `node` in each. Enter these lines in both REPLs.

   ```js
   let userId, view;
   const socket = new (require("ws"))("ws://127.0.0.1:3000");
   socket.on("message", (raw) => { const message = JSON.parse(raw.toString()); if (message.userId) userId = message.userId; if (message.words) view = message; console.dir(message); });
   const post = async (action, body) => { const response = await fetch("http://127.0.0.1:3000/room/42/" + action, { method: "POST", headers: { userid: userId, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: JSON.stringify(body) }); console.log(response.status, await response.text()); };
   ```

2. Keep both connections open. Once each REPL prints its own `userId`, join room 42 in both.

   ```js
   socket.send(JSON.stringify({ roomId: 42 }));
   ```

3. Check `view.guide` in each REPL. The client with `true` can run `view.words` to see the teams. In that REPL, give a clue.

   ```js
   await post("keys", { word: "bridge", count: 1 });
   ```

4. In the guesser's REPL, try an invalid index, then use a teammate's zero-based index from the guide's board. Both clients receive an update after a valid guess.

   ```js
   await post("guess", { wordIndex: -1 }); // 400 Word index must be an integer within the board
   await post("guess", { wordIndex: 0 }); // Replace 0 with a teammate's index
   ```

5. If the guesser is still active, run `await post("endturn")` there. Either player can run `await post("refresh")` to deal a fresh board and swap roles. Run `socket.close()` and then `.exit` in each REPL when finished.

## WebSocket protocol

The first message is `{"userId":"7ad46824-4b62-4bab-82d0-09d008ec8c07"}`. Use the returned ID in the `userid` header for HTTP actions. Send a text JSON object to join or switch rooms.

```json
{"roomId":42}
```

Room IDs are finite JavaScript numbers. Zero, negative IDs, and fractional IDs are valid. In an HTTP path, use the room ID's canonical JavaScript string, such as `42` or `-2.5`. A socket occupies one room at a time. Joining an unused ID creates a room. A new connection can take an offline seat in a room with a remaining player. A failed switch leaves the current seat and subscription in place.

After a join and after each successful game action, the affected clients receive a view with this shape. The word array is abbreviated here.

```json
{
  "guide": false,
  "words": [
    {"word": "APPLE", "active": false},
    {"word": "TRAIN", "team": "teammate", "active": true}
  ],
  "currentKey": {"word": "bridge", "count": 1},
  "isActivePlayer": true,
  "gameOver": false,
  "win": false
}
```

A guide receives the team for every word. In a guesser's view, the `team` field appears only after a word is revealed, including after game over. An empty `currentKey` is `{}`. Both players receive `isActivePlayer: false` when the game is over.

Application errors are JSON strings on the same connection. Sending `{"roomId":"42"}` returns `"Room ID must be a finite number"`. Invalid JSON, unsupported binary messages, and a full room also get an error string. A message over 1 KiB closes that socket with WebSocket code `1009`. The server uses ping/pong to remove unresponsive connections.

## HTTP actions

All actions are `POST /room/:roomId/<action>` and require the `userid` header from a live member of that room. For `keys` and `guess`, send a JSON object with `Content-Type: application/json`. The HTTP JSON body limit is 100 KiB.

| Action | Who can use it | Request body | HTTP 200 response |
| --- | --- | --- | --- |
| `keys` | Active guide | `{"word":"bridge","count":1}`. The word must contain a non-whitespace character. The count must be a positive safe integer. | Empty |
| `guess` | Active guesser | `{"wordIndex":0}`. Indices are integers from 0 to 19. | `{"team":"teammate","isActivePlayer":true}`, with an `enemyIndex` when a separate enemy word was revealed |
| `endturn` | Active guesser | Empty | `{"enemyIndex":3}` |
| `refresh` | Either live room member | Empty | Empty. Both clients receive the new board over WebSocket. |

The clue passes play to the guesser with `count + 1` guesses. Guessing a teammate can continue the turn while guesses remain. When the turn ends before the game is over, the server reveals an unrevealed enemy and hands play back to the guide if the round continues. Revealing every teammate wins. Revealing the bomb or every enemy loses.

HTTP errors are plain text with a status code. For example, a guess with `{"wordIndex":"0"}` by an active guesser returns status 400 and the text `Word index must be an integer within the board`.

| Status | Meaning |
| --- | --- |
| 400 | Invalid room ID, JSON, clue, or word index, or the word is already revealed |
| 401 | Missing, invalid, disconnected, or nonmember user ID for an existing room |
| 403 | Wrong role or turn, the game is over, or a refresh is in progress |
| 404 | Unknown room or route |
| 413 | JSON request body too large |
| 415 | Unsupported request encoding or charset |
| 500 | Internal failure, with the generic response `500 Internal Server Error` |

## Tests and limitations

The built-in Node test runner starts real HTTP and WebSocket servers on temporary loopback ports. The integration tests cover invalid messages and requests, private room views, room switching, refresh, and socket cleanup. Deterministic domain tests cover overlapping joins, refresh failures and races, turn handling, and win/loss outcomes. The syntax check uses Node's parser for JavaScript files. GitHub Actions is configured to run the lockfile install, syntax check, and tests on pushes and pull requests.

Rooms and connection IDs are kept in one process. A restart loses all rooms and rounds. A room is removed once its last player leaves. Reconnecting issues a new ID, which can fill a free seat if the room still exists. The ID acts as a bearer credential for that connection. The app has no accounts, durable identity, or state sharing across processes. CORS lets browser clients call the API and does not verify who sent a request.

`package.json` declares ISC. The repository has no license text, and the rights to redistribute the bundled word list and existing logo need owner confirmation.
