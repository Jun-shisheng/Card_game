const test = require('node:test');
const assert = require('node:assert/strict');
const tray = require('../web/dice-table.js');
const engine = require('../web/engine.js');

const openingDice = engine.roles.map(seat => ({seat}));

function upwardFace(die) {
  const [x, y, z, w] = die.q;
  // World-up components of all six face normals after the settled rigid-body rotation.
  const upX = 2 * (x*y + w*z), upY = 1 - 2 * (x*x + z*z), upZ = 2 * (y*z - w*x);
  const vertical = [upX, -upX, upY, -upY, upZ, -upZ];
  return [3, 4, 1, 6, 2, 5][vertical.indexOf(Math.max(...vertical))];
}

function verifyPhysicalFaces(state, roll) {
  for (const die of roll.dice) {
    const expected = upwardFace(die);
    assert.equal(die.value, expected, die.seat + ' settled quaternion disagrees with announced face');
    assert.equal(roll.values[die.seat], expected);
    assert.equal(state.players.find(p => p.role === die.seat).die, expected);
  }
}

function collisionWitnesses(aspect, seats) {
  const cases = [];
  for (let openingSeed = 1; openingSeed <= 8 && cases.length < 2; openingSeed++) {
    const opening = tray.simulate(openingDice, {seed:openingSeed, aspect, seats});
    for (let seed = 1; seed <= 24; seed++) {
      const options = {seed, aspect, seats, previous:opening.dice, targetSeat:'moon'};
      const reroll = tray.simulate([{seat:'sun'}], options);
      const targetHit = reroll.events.some(event => event.kind === 'dice'
        && event.seats.includes('sun') && event.seats.includes('moon'));
      if (targetHit && reroll.changed.includes('moon')) {
        cases.push({opening, reroll, options});
        break;
      }
    }
  }
  assert.equal(cases.length, 2, 'Expected targeted overturns in at least two separate opening layouts');
  return cases;
}

for (const [device, aspect] of [['desktop', 3.3], ['mobile', 1.7]]) {
  test(device + ' targeted collisions change the opposing face and subsequent attack', () => {
    const seats = {near:'sun', left:'moon', right:'star'};
    for (const {opening, reroll, options} of collisionWitnesses(aspect, seats)) {
      assert.ok(opening.floorBounces > 0);
      const state = engine.create();
      engine.startRound(state, {physical:true});
      engine.applyOpeningFaces(state, opening.values);
      verifyPhysicalFaces(state, opening);
      const before = engine.combatOptions(state, 'moon').attack;
      const logs = engine.applyReroll(state, 'sun', null, reroll.values);
      verifyPhysicalFaces(state, reroll);
      assert.ok(logs.some(line => line.includes('碰撞') && line.includes('月')));
      const after = engine.combatOptions(state, 'moon').attack;
      assert.notEqual(after, before);
      assert.equal(after, reroll.values.moon);
      assert.deepEqual(tray.simulate([{seat:'sun'}], options).values, reroll.values);

      engine.endObserve(state);
      engine.resolveFortune(state, {});
      engine.resolveStrategy(state, {});
      engine.resolveCombat(state, {moon:{action:'attack', target:'star'}});
      assert.equal(state.lastHits[0].attacker, 'moon');
      assert.equal(state.lastHits[0].attack, after);
    }
  });
}

test('choosing each human role rotates measured launch positions and directions onto the three table edges', () => {
  for (let index = 0; index < engine.roles.length; index++) {
    const seats = {
      near:engine.roles[index],
      left:engine.roles[(index+1)%3],
      right:engine.roles[(index+2)%3]
    };
    const roll = tray.simulate(openingDice, {seed:4, aspect:3.3, seats});
    assert.deepEqual(roll.seats, seats);
    assert.notEqual(roll.seats, seats);
    const launch = slot => roll.launches.find(record => record.seat === seats[slot]);
    const near = launch('near'), left = launch('left'), right = launch('right');
    assert.equal(near.slot, 'near'); assert.equal(left.slot, 'left'); assert.equal(right.slot, 'right');
    assert.ok(near.z > left.z && near.z > right.z && near.vz < 0);
    assert.ok(left.x < near.x && near.x < right.x && left.vx > 0 && right.vx < 0);
    for (const entry of roll.launches) {
      assert.ok(entry.pathLength > 1 && entry.maxY > entry.y, entry.seat + ' should travel and rise');
    }
  }
});
