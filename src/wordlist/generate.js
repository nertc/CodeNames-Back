const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { WORDS } = require("./words");

const wordlist = [...new Set(
  readFileSync(join(__dirname, "../../wordlist.txt"), "utf8")
    .split(/\r?\n/)
    .map((word) => word.trim())
    .filter(Boolean)
)];

if (wordlist.length < WORDS) {
  throw new Error("The word list does not contain enough unique words");
}

function generateWords(random = Math.random) {
  const pool = [...wordlist];
  for (let i = 0; i < WORDS; i++) {
    const index = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[index]] = [pool[index], pool[i]];
  }
  return pool.slice(0, WORDS);
}

module.exports = {
  generateWords,
};
