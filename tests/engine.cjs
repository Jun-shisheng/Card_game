// Run with: node --test tests/engine.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../web/engine.js');

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function fixture(dice = [3, 3, 3], format = 'classic') {
  const state = game.create(() => 0.5, format);
  game.startRound(state);
  state.players.forEach((p, index) => { p.die = dice[index]; });
  return state;
}

function playCard(state, role, type, target) {
  const owner = state.players.find(p => p.role === role);
  const card = {id: 100 + game.roles.indexOf(role), type};
  owner.hand = [card];
  return {card: card.id, target};
}

const attack = target => ({action: 'attack', target});

test('three separate D6 rolls feed each seat’s own combat values', () => {
  for (let sun = 1; sun <= 6; sun++) {
    for (let moon = 1; moon <= 6; moon++) {
      for (let star = 1; star <= 6; star++) {
        const sequence = [];
        const state = game.create(() => sequence.shift() ?? 0);
        sequence.push(...[sun, moon, star].map(value => (value - 0.5) / 6));
        game.startRound(state);
        assert.deepEqual(state.players.map(p => p.die), [sun, moon, star]);
        const values = game.roles.map(role => {
          const options = game.combatOptions(state, role);
          return [options.attack, options.defend];
        });
        assert.deepEqual(values, [[sun + 2, sun], [moon, moon + 2], [star + 1, star + 1]]);
      }
    }
  }
});

test('legacy independent-D6 reroll and simultaneous 星盾/天光/月影 resolve before reveal', () => {
  const state = fixture([1, 2, 3]);
  game.resolveObserve(state, {moon: playCard(state, 'moon', 'reroll')});
  assert.deepEqual(state.players.map(p => p.die), [1, 4, 3]);
  game.resolveFortune(state, {
    sun: playCard(state, 'sun', 'starshield'),
    moon: playCard(state, 'moon', 'moonshadow', 'sun'),
    star: playCard(state, 'star', 'skylight')
  });
  assert.deepEqual(state.players.map(p => p.die), [1, 4, 4]);

  const stacked = fixture([4, 2, 3]);
  game.resolveObserve(stacked, {});
  game.resolveFortune(stacked, {
    moon: playCard(stacked, 'moon', 'moonshadow', 'sun'),
    star: playCard(stacked, 'star', 'moonshadow', 'sun')
  });
  assert.equal(stacked.players[0].die, 2);
});

test('physical opening and free reroll update every settled die, including collision targets', () => {
  const state = fixture([2, 2, 2]);
  game.applyOpeningFaces(state, {sun:2});
  game.applyOpeningFaces(state, {sun:3, moon:1});
  game.applyOpeningFaces(state, {sun:3, moon:1, star:4});
  assert.deepEqual(state.players.map(p => p.die), [3, 1, 4]);
  const card = playCard(state, 'sun', 'reroll');
  assert.deepEqual(game.observeOptions(state,'sun'), {free:true, extraCardId:null});
  assert.deepEqual(game.applyReroll(state,'sun',card.card,{sun:4}), []);
  assert.deepEqual(game.applyReroll(state,'sun',null,{moon:5}), []);
  const logs = game.applyReroll(state,'sun',null,{sun:5, moon:6, star:4});
  assert.ok(logs.some(line => line.includes('碰撞') && line.includes('月骰由 1 变为 6')));
  assert.ok(logs.every(line => !line.includes('星骰')));
  assert.deepEqual(game.observeOptions(state,'sun'), {free:false, extraCardId:card.card});
  assert.deepEqual(game.applyReroll(state,'sun',null,{sun:3}), []);
  assert.deepEqual(game.applyReroll(state,'sun',card.card,{sun:2,moon:7}), []);
  assert.equal(state.players[0].hand.length, 1);
  game.applyReroll(state,'sun',card.card,{sun:4,moon:5,star:1});
  assert.equal(state.players[0].hand.length, 0);
  assert.equal(state.discard.at(-1).id, card.card);
  assert.deepEqual(game.observeOptions(state,'sun'), {free:false, extraCardId:null});
  assert.deepEqual(game.applyReroll(state,'sun',card.card,{sun:1}), []);

  // Moon can read the new public 5 before deciding whether to throw.
  assert.deepEqual(game.observeOptions(state,'moon'), {free:true, extraCardId:null});
  assert.equal(state.players[1].die, 5);
  game.endObserve(state);
  assert.deepEqual(game.applyOpeningFaces(state,{star:6}), []);
  assert.deepEqual(game.applyReroll(state,'moon',null,{moon:1}), []);
  game.resolveFortune(state,{});
  game.resolveStrategy(state,{});
  game.resolveCombat(state,{moon:attack('star')});
  assert.deepEqual(state.lastHits, [{attacker:'moon',target:'star',broke:true,attack:5,defense:2}]);
  game.startRound(state);
  for (const role of game.roles) assert.equal(game.observeOptions(state,role).free,true);
});

test('authoritative physics never draws a replacement random face', () => {
  let allowRandom = true;
  const state = game.create(() => {
    if (!allowRandom) throw new Error('Unexpected RNG after physical input');
    return 0.4;
  });
  allowRandom = false;
  game.startRound(state,{physical:true});
  assert.deepEqual(state.players.map(p => p.die), [0,0,0]);
  assert.deepEqual(game.endObserve(state), []);
  assert.equal(game.observeOptions(state,'sun').free, false);
  game.applyOpeningFaces(state,{sun:1,moon:2,star:3});
  game.applyReroll(state,'sun',null,{sun:6,moon:5,star:3});
  assert.deepEqual(game.applyOpeningFaces(state,{moon:1}), []);
  assert.deepEqual(state.players.map(p => p.die), [6,5,3]);
  game.resolveObserve(state,{}, {sun:1,moon:1,star:1});
  assert.deepEqual(state.players.map(p => p.die), [6,5,3]);
});

test('分光、破暗、双星、碎甲 affect the damage resolved against the correct seat', () => {
  function scenario(type, dark = 0) {
    const state = fixture([3, 3, 6]);
    state.phase = 'strategy';
    state.players[0].dark = dark;
    game.resolveStrategy(state, {sun: playCard(state, 'sun', type)});
    game.resolveCombat(state, {sun: {...attack('moon'), split: 2}, star: attack('sun')});
    return state.lastHits;
  }
  const split = scenario('splitlight');
  assert.equal(split.find(h => h.attacker === 'sun').attack, 4);
  assert.equal(split.find(h => h.target === 'sun').defense, 1);
  assert.ok(scenario('breakdark', 2).some(h => h.attacker === 'sun'));
  const double = scenario('doublestar').filter(h => h.attacker === 'sun');
  assert.deepEqual(double.map(h => [h.target, h.attack]), [['moon', 2.5], ['star', 2.5]]);
  const shatter = scenario('shatter').find(h => h.attacker === 'sun');
  assert.equal(shatter.defense, 4);
  assert.equal(shatter.broke, true);
});

test('净化 and 暗流 settle alongside the three-defender penalty', () => {
  const state = fixture();
  state.players[1].dark = 2;
  state.players[2].dark = 1;
  state.phase = 'strategy';
  game.resolveStrategy(state, {
    moon: playCard(state, 'moon', 'purify'),
    star: playCard(state, 'star', 'darkflow', 'sun')
  });
  game.resolveCombat(state, {moon: attack('star')});
  assert.equal(state.lastHits.length, 0);
  assert.deepEqual(state.players.map(p => p.dark), [2, 2, 1]);
});

test('夺辉 and block rewards reflect the selected format; resolving twice is safe', () => {
  for (const format of Object.keys(game.formats)) {
    const state = fixture([1, 2, 6], format);
    state.phase = 'strategy';
    game.resolveStrategy(state, {sun: playCard(state, 'sun', 'gloryseize')});
    const plans = {sun: attack('moon'), moon: attack('star')};
    game.resolveCombat(state, plans);
    assert.equal(state.players[0].light, game.formats[format].stealGain);
    assert.equal(state.players[2].light, game.formats[format].blockGain);
    const previous = JSON.stringify(state);
    game.resolveCombat(state, plans);
    assert.equal(JSON.stringify(state), previous);
  }
});

test('concurrent winners tie and a darkness threshold disqualifies only that seat', () => {
  const state = fixture([4, 5, 6]);
  state.phase = 'combat';
  state.players[0].light = state.players[1].light = 6;
  game.resolveCombat(state, {sun: attack('moon'), moon: attack('sun'), star: attack('sun')});
  assert.deepEqual(game.result(state), {type:'tie', roles:['sun','moon']});
  assert.equal(state.scoreChanges.sun.light, 1, 'settlement reports the net gain up to the victory threshold');
  assert.equal(state.scoreChanges.moon.light, 1);
  state.players[0].dark = 4;
  assert.deepEqual(game.result(state), {type:'win', roles:['moon']});
});

test('a full hand and a reshuffled discard conserve every card', () => {
  const state = fixture();
  for (let i = 0; i < 40; i++) {
    state.phase = 'resolve';
    for (const p of state.players) state.discard.push(...p.hand.splice(0, 1));
    game.startRound(state);
    const allCards = [...state.players.flatMap(p => p.hand), ...state.deck, ...state.discard];
    assert.equal(allCards.length, 53);
    assert.equal(new Set(allCards.map(c => c.id)).size, 53);
    assert.ok(state.players.every(p => p.hand.length <= 5));
  }
});

test('AI cannot inspect its opponents’ private decisions or hands', () => {
  const state = fixture();
  for (const opponent of state.players.slice(1)) {
    for (const key of ['hand', 'tactic', 'tacticTarget']) {
      Object.defineProperty(opponent, key, {get() {throw new Error('Read private ' + key);}});
    }
  }
  for (const phase of ['observe', 'fortune', 'strategy', 'combat']) game.ai(state, 'sun', phase);
});

test('historical card-only independent-D6 benchmark, seeds 1–3000 per format (no physics or free throws)', t => {
  for (const format of Object.keys(game.formats)) {
    const counts = {sun:0, moon:0, star:0, tie:0, loss:0};
    let rounds = 0;
    for (let seed = 1; seed <= 3000; seed++) {
      const s = game.create(seeded(seed), format);
      while (!game.result(s) && s.round < 100) {
        game.startRound(s);
        for (const [phase, step] of [
          ['observe', game.resolveObserve], ['fortune', game.resolveFortune],
          ['strategy', game.resolveStrategy], ['combat', game.resolveCombat]
        ]) {
          const plans = Object.fromEntries(game.activeRoles(s).map(role => [role, game.ai(s, role, phase)]));
          step(s, plans);
        }
      }
      const outcome = game.result(s);
      assert.ok(outcome, 'Unfinished game for seed ' + seed);
      counts[outcome.type === 'win' ? outcome.roles[0] : outcome.type]++;
      rounds += s.round;
    }
    t.diagnostic(JSON.stringify({format, counts, meanRounds: rounds / 3000}));
  }
});
