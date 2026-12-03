const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../web/engine.js');
const puzzle = require('../web/puzzle.js');

test('on the same dice Shatter changes a block to a breach, eliminating only Moon', () => {
  const keep = puzzle.replay('sun','keep','moon');
  const attack = puzzle.replay('sun','shatter','moon');
  assert.deepEqual(attack.players.map(p=>p.die), [2,2,5]);
  assert.deepEqual(keep.lastHits, [{attacker:'sun',target:'moon',attack:4,defense:4,broke:false}]);
  assert.deepEqual(attack.lastHits, [{attacker:'sun',target:'moon',attack:4,defense:3,broke:true}]);
  assert.deepEqual(attack.players.map(p=>[p.light,p.dark]), [[5,0],[3,4],[0,2]]);
  assert.deepEqual(attack.eliminatedThisRound,['moon']);
  assert.deepEqual(engine.activeRoles(attack), ['sun','star']);
  assert.equal(engine.result(attack), null);
  assert.deepEqual(puzzle.comparison('sun','shatter','moon').state.lastHits,keep.lastHits);
  engine.startRound(attack, {physical:true});
  engine.applyOpeningFaces(attack,{sun:1,star:6});
  assert.equal(attack.round,2);
  assert.deepEqual(attack.players.map(p=>p.die), [1,0,6]);
});

test('Moonshadow must hit the attacker to counter Shatter on identical opening faces', () => {
  for (const role of ['sun','moon']) {
    const initial = puzzle.position(role);
    assert.deepEqual(initial.players.map(p=>p.die), [2,2,5]);
    assert.deepEqual(initial.players.map(p=>p.hand.map(card=>card.type)), [['shatter'],['moonshadow'],[]]);
  }
  for (const miss of ['star','keep']) {
    const loss = puzzle.replay('moon',miss);
    assert.deepEqual(loss.eliminatedThisRound,['moon']);
    assert.deepEqual(engine.activeRoles(loss),['sun','star']);
  }
  const counter = puzzle.replay('moon','sun');
  assert.deepEqual(counter.players.map(p=>p.die), [1,2,5]);
  assert.deepEqual(counter.lastHits,[{attacker:'sun',target:'moon',attack:3,defense:3,broke:false}]);
  assert.deepEqual(counter.players.map(p=>[p.light,p.dark]), [[3,1],[5,3],[0,2]]);
  assert.deepEqual(engine.activeRoles(counter),engine.roles);
  assert.equal(engine.result(counter),null);
  assert.deepEqual(puzzle.comparison('moon','sun','moon').state.eliminatedThisRound,['moon']);
});

test('choosing Star for the attack changes the target of Shatter', () => {
  const state = puzzle.replay('sun','shatter','star');
  assert.deepEqual(state.lastHits,[{attacker:'sun',target:'star',attack:4,defense:5,broke:false}]);
  assert.deepEqual(state.players.map(p=>p.dark), [1,3,2]);
});
