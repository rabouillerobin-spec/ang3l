const test = require('node:test');
const assert = require('node:assert/strict');
const { GAME_PACK_COMMANDS } = require('../src/game-pack');
const { GAME_COMMANDS } = require('../src/games-commands');

test('game pack adds fifty distinct registered commands with supported shared modes', () => {
  assert.equal(GAME_PACK_COMMANDS.length, 50);
  assert.equal(new Set(GAME_PACK_COMMANDS.map(item => item.name)).size, 50);
  assert.equal(GAME_COMMANDS.length, 61);
  const modes = new Set(['roll','slots','lottery','pick','teams','random','highlow','oracle','fortune','quiz','riddle','math','word','wordrace','wordduel','numberguess','blackjack','dicebattle','craps','wheel','rps','reaction','memory','wordconnect']);
  assert.ok(GAME_PACK_COMMANDS.every(item => modes.has(item.mode)));
  assert.ok(GAME_PACK_COMMANDS.every(item => item.syntax.startsWith('!') && item.description.length > 10));
});
