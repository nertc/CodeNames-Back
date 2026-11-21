const { randomUUID } = require("node:crypto");

function generateUserId(users) {
  let id;
  do {
    id = randomUUID();
  } while (users.has(id));
  users.add(id);
  return id;
}

module.exports = {
  generateUserId,
};
