const { generateTeams } = require("../teams/generate");
const { generateWords } = require("../wordlist/generate");

function generateWordTeamPair(random = Math.random) {
  const words = generateWords(random);
  const teams = generateTeams(random);
  return words.map((word, i) => ({
    word,
    team: teams[i],
    active: false,
  }));
}

module.exports = {
  generateWordTeamPair,
};
