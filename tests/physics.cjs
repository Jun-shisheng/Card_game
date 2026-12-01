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

test('the four square rails enclose the same settled cubes across screen shapes', () => {
  const {Quaternion, Vec3} = require('../web/vendor/cannon-es.js');
  function checkCorners(roll) {
    assert.equal(roll.arenaHalfWidth, roll.arenaHalfDepth);
    const h=roll.dieHalfExtent;
    assert.ok(h>0);
    for (const die of roll.dice) {
      const q = new Quaternion(...die.q);
      for (const x of [-h, h]) for (const y of [-h, h]) for (const z of [-h, h]) {
        const corner = q.vmult(new Vec3(x, y, z));
        // A discrete contact solver permits a small resting penetration into the rail.
        assert.ok(Math.abs(die.x + corner.x) <= roll.arenaHalfWidth + .015);
        assert.ok(Math.abs(die.z + corner.z) <= roll.arenaHalfDepth + .015);
      }
    }
  }
  for (const seed of [2, 5, 9, 17, 28, 51]) {
    const opening = tray.simulate(openingDice, {seed, aspect:3.7});
    const portrait = tray.simulate(openingDice, {seed, aspect:.85});
    assert.deepEqual(portrait.dice, opening.dice);
    checkCorners(opening);
    const reroll = tray.simulate([{seat:'sun'}], {seed, previous:opening.dice, targetSeat:'moon'});
    checkCorners(reroll);
  }
});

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

test('personal pages replay one recorded table and can restore an overturned die', async () => {
  const [witness]=collisionWitnesses(1.7,{near:'sun',left:'moon',right:'star'});
  const replay=tray.recordThrow([{seat:'sun'}],witness.options);
  assert.deepEqual(replay.dice,witness.reroll.dice);
  assert.ok(replay.frames.length>=Math.floor(replay.time*60));
  assert.ok(replay.changed.includes('moon'));
  for(const seat of engine.roles){
    tray.setViewer(seat);
    tray.restore(witness.opening.dice);
    const played=await tray.playRecorded(structuredClone(replay),{startedAt:Date.now()-12000});
    assert.deepEqual(played.values,witness.reroll.values);
    assert.deepEqual(tray.read(),witness.reroll.dice);
  }
  tray.reset();tray.setViewer(null);
});

test('impact highlights point along the contact normal on all three kinds of surface', () => {
  const recording=tray.recordThrow(openingDice,{seed:17});
  const kinds=new Set();
  for(const hit of recording.events){
    const {x,y,z}=hit.normal;
    assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-6);
    const frame=recording.frames[Math.min(recording.frames.length-1,Math.round(hit.time*60))];
    const first=frame.find(d=>d.seat===hit.seats[0]);
    const from=hit.kind==='dice'?first:hit;
    const to=hit.kind==='dice'?frame.find(d=>d.seat===hit.seats[1]):first;
    assert.ok((to.x-from.x)*x+(to.y-from.y)*y+(to.z-from.z)*z>0,hit.kind+' normal reversed');
    kinds.add(hit.kind);
  }
  assert.deepEqual([...kinds].sort(),['dice','floor','wall']);
});

test('each seat varies its launch speed, elevation and spin across independent throws', () => {
  const samples=new Map(engine.roles.map(seat=>[seat,[]]));
  const contactSequences=new Set();
  for (let seed=1;seed<=24;seed++) {
    const roll=tray.simulate(openingDice,{seed});
    for(const launch of roll.launches){
      const horizontal=Math.hypot(launch.vx,launch.vz);
      // Every opening aims through the central patch, independently of which camera watches.
      assert.ok(launch.x*launch.vx+launch.z*launch.vz<0);
      assert.ok(Math.abs(launch.x*launch.vz-launch.z*launch.vx)/horizontal<=1.18+1e-6);
      const speed=Math.hypot(horizontal,launch.vy);
      const angle=Math.atan2(launch.vy,horizontal);
      const spin=Math.hypot(launch.wx,launch.wy,launch.wz);
      assert.ok(speed>0&&angle>0&&angle<Math.PI/2&&spin>0);
      samples.get(launch.seat).push({speed,angle,spin});
    }
    contactSequences.add(roll.events.slice(0,4).map(e=>e.kind+'-'+e.seats.join('+')).join('/'));
  }
  for(const launches of samples.values()){
    for(const key of ['speed','angle','spin']){
      const values=launches.map(launch=>launch[key]);
      assert.ok(new Set(values).size>20, key+' should vary independently for each seat');
    }
  }
  assert.ok(contactSequences.size>3,'Collisions must not replay a fixed opening sequence');
});

test('openings reach contact promptly and visibly tumble after crossing the rim', () => {
  const samples = 16;
  let firstContactSeconds = 0, turnsInside = 0;
  for (let seed = 1; seed <= samples; seed++) {
    const roll = tray.recordThrow(openingDice, {seed});
    firstContactSeconds += roll.events[0].time;
    for (const [dieIndex] of openingDice.entries()) {
      const entry = roll.frames.findIndex(frame => {
        const die = frame[dieIndex];
        return Math.abs(die.x) < roll.arenaHalfWidth && Math.abs(die.z) < roll.arenaHalfDepth;
      });
      assert.ok(entry >= 0 && entry + 30 < roll.frames.length);
      // Sum the physical orientations at 60 Hz through the first half second
      // inside the tray, so a fast off-screen windup alone cannot satisfy this.
      for (let i = entry + 1; i <= entry + 30; i++) {
        const a = roll.frames[i - 1][dieIndex].q, b = roll.frames[i][dieIndex].q;
        const dot = a.reduce((sum, value, axis) => sum + value * b[axis], 0);
        turnsInside += Math.acos(Math.min(1, Math.abs(dot))) / Math.PI;
      }
    }
  }
  assert.ok(firstContactSeconds / samples < .73, 'First physical contact should arrive early in the throw');
  assert.ok(turnsInside / (samples * openingDice.length) > 1.7, 'Tumbling should remain visible inside the rim');
});
