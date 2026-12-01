const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../web/engine.js');

const lineup = {sun:'fool', moon:'temperance', star:'magician'};
const activate = {ability:true};
const attack = target => ({action:'attack',target});

function duringFortune({dice = [2,3,3], dark = [0,0,0], light = [0,0,0], cast = lineup} = {}) {
  const state = game.create(() => .5, 'standard', cast);
  state.players.forEach((p,i) => { p.dark = dark[i]; p.light = light[i]; });
  game.startRound(state, {physical:true});
  game.applyOpeningFaces(state, Object.fromEntries(game.roles.map((r,i) => [r,dice[i]])));
  game.endObserve(state);
  return state;
}
function strategy(setup) {
  const state = duringFortune(setup);
  game.resolveFortune(state,{});
  return state;
}

test('all six unique lineups are valid, and each person can occupy any of the three seats', () => {
  const assignments = new Set();
  for (const first of Object.keys(game.characters)) {
    for (const second of Object.keys(game.characters).filter(id => id !== first)) {
      const third = Object.keys(game.characters).find(id => id !== first && id !== second);
      const cast = {sun:first,moon:second,star:third};
      const state = strategy({cast});
      for (const p of state.players) {
        assert.equal(p.character,cast[p.role]);
        assert.equal(game.abilityOptions(state,p.role).available,true);
        assignments.add(p.role+'/'+p.character);
      }
    }
  }
  assert.equal(assignments.size,9);
  for (const cast of [{}, {...lineup,moon:'fool'}, {...lineup,star:'missing'}])
    assert.throws(() => game.create(Math.random,'standard',cast), RangeError);
  assert.equal(game.abilityOptions(strategy({cast:null}),'sun').available,false);
});

test('strategy declares one ability or one card atomically; public reveal waits for combat', () => {
  const state = strategy();
  const [sun, moon] = state.players;
  sun.hand = [{id:105,type:'gloryseize'}];
  const before = structuredClone(state);
  assert.throws(() => game.resolveStrategy(state,{sun:{card:105},moon:{ability:true,target:'moon'}}));
  assert.deepEqual(state,before);
  assert.throws(() => game.resolveStrategy(state,{sun:{ability:true,card:105}}));
  assert.deepEqual(state,before);
  const logs = game.resolveStrategy(state,{sun:{card:105},moon:{ability:true,target:'sun'}});
  assert.equal(moon.abilityUsed,false);
  assert.equal(moon.abilityActive,true);
  assert.equal(moon.abilityTarget,'sun');
  assert.ok(!logs.join('').includes('分杯'));
  assert.equal(sun.tactic,'gloryseize');
  const reveal = game.resolveCombat(state,{sun:attack('star')});
  assert.ok(reveal.some(line => line.includes('分杯') && line.includes('保护日位')));
  assert.ok(reveal.some(line => line.includes('未触发')));
  assert.ok(moon.abilityUsed);
  game.startRound(state);
  game.endObserve(state);
  game.resolveFortune(state,{});
  assert.equal(moon.abilityActive,false);
  assert.equal(moon.abilityTarget,null);
  assert.equal(game.abilityOptions(state,'moon').available,false);
  assert.throws(() => game.resolveStrategy(state,{moon:{ability:true,target:'sun'}}));
});

test('fool must single-attack, avoids only its sole blocked-attack penalty and preserves block reward', () => {
  const state = strategy({dice:[2,2,4]});
  game.resolveStrategy(state,{sun:activate});
  assert.equal(game.combatOptions(state,'sun').mustAttack,true);
  for (const plan of [{action:'defend'}, attack('sun'), {action:'attack'}]) {
    assert.throws(() => game.resolveCombat(state,{sun:plan}));
    assert.equal(state.players[0].abilityUsed,false);
    assert.deepEqual(state.lastHits,[]);
  }
  game.resolveCombat(state,{sun:attack('moon')});
  assert.deepEqual(state.scoreChanges.sun,{dark:0,light:0});
  assert.equal(state.players[1].light,2);
  assert.equal(state.players[0].abilityUsed,true);
  const together = strategy({dice:[2,4,6]});
  game.resolveStrategy(together,{sun:activate});
  game.resolveCombat(together,{sun:attack('star'), moon:attack('sun')});
  assert.equal(together.players[0].dark,2); // one blocked attack and one incoming breach
  const successful = strategy({dice:[6,1,1]});
  game.resolveStrategy(successful,{sun:activate});
  game.resolveCombat(successful,{sun:attack('moon')});
  assert.equal(successful.players[0].light,2);
  assert.equal(successful.players[0].abilityUsed,true);
  const locked = strategy({dark:[2,0,0]});
  assert.throws(() => game.resolveStrategy(locked,{sun:activate}));
});

test('temperance redirects only the first ordered breach, including when its own attack hits the ward', () => {
  const state = strategy({dice:[3,3,1]});
  game.resolveStrategy(state,{moon:{ability:true,target:'star'}});
  const log = game.resolveCombat(state,{sun:attack('star'),moon:attack('star')});
  assert.deepEqual(state.lastHits.map(hit => hit.attacker),['moon','sun']);
  assert.equal(state.players[1].dark,1);
  assert.equal(state.players[2].dark,1);
  assert.ok(log.find(line => line.includes('「分杯」生效')).startsWith('月攻星'));
  const barred = strategy({dark:[0,3,0]});
  assert.throws(() => game.resolveStrategy(barred,{moon:{ability:true,target:'star'}}));
});

test('temperance does not intercept dark transfer, all-defense or a failed strike by its ward', () => {
  const state = strategy({dice:[1,2,3],dark:[1,0,0]});
  state.players[0].hand=[{type:'darkflow',id:100}];
  game.resolveStrategy(state,{sun:{card:100,target:'star'},moon:{ability:true,target:'star'}});
  game.resolveCombat(state,{});
  assert.equal(state.players[2].dark,2);
  assert.equal(state.players[1].dark,1);
  const blocked = strategy({dice:[6,2,1]});
  game.resolveStrategy(blocked,{moon:{ability:true,target:'star'}});
  game.resolveCombat(blocked,{star:attack('sun')});
  assert.equal(blocked.players[2].dark,1);
  assert.equal(blocked.players[1].dark,0);
});

test('magician uses the post-fortune value, before seat bonus, without changing die or bypassing attack lock', () => {
  for (const role of game.roles) {
    const cast = {...lineup};
    [cast.star,cast[role]] = [cast[role],cast.star];
    for (const d of [1,2,3]) {
      const s = strategy({cast,dice:[d,d,d]});
      game.resolveStrategy(s,{[role]:activate});
      const options = game.combatOptions(s,role);
      assert.equal(options.combatDie,7-d);
      assert.equal(options.attack,7-d+({sun:2,moon:0,star:1})[role]);
      assert.equal(options.defend,7-d+({sun:0,moon:2,star:1})[role]);
      assert.equal(s.players.find(p => p.role === role).die,d);
    }
  }
  const state = duringFortune({dice:[2,3,4], dark:[0,0,2]});
  state.players[0].hand = [{id:123,type:'moonshadow'}];
  game.resolveFortune(state,{sun:{card:123,target:'star'}});
  assert.equal(state.players[2].die,3);
  game.resolveStrategy(state,{star:activate});
  const options = game.combatOptions(state,'star');
  assert.equal(options.canAttack,false);
  assert.equal(options.combatDie,4);
  assert.equal(options.defend,5);
  assert.equal(state.players[2].die,3);
  game.resolveCombat(state,{sun:attack('star')});
  assert.equal(state.lastHits[0].defense,5);
  assert.equal(state.players[2].light,2);
  const high = strategy({dice:[2,2,4]});
  assert.throws(() => game.resolveStrategy(high,{star:activate}));
});

test('redirected darkness can end the game before victory; normal shared victories still apply', () => {
  const state = strategy({dice:[6,1,6], dark:[0,2,0], light:[5,0,0]});
  game.resolveStrategy(state,{moon:{ability:true,target:'star'}});
  game.resolveCombat(state,{sun:attack('star'),star:attack('moon')});
  assert.equal(state.players[0].light,7);
  assert.equal(state.players[1].dark,4);
  assert.deepEqual(game.result(state),{type:'loss',roles:['moon']});
  const tie = strategy({dice:[5,5,1],light:[5,5,0]});
  game.resolveStrategy(tie,{moon:{ability:true,target:'star'}});
  game.resolveCombat(tie,{sun:attack('star'),moon:attack('star')});
  assert.deepEqual(game.result(tie),{type:'tie',roles:['sun','moon']});
});

test('only intercepted shadows create a shield notice, and the resulting value gates magician', () => {
  function apply(shield, shadows, cast=lineup) {
    const state = duringFortune({dice:[3,2,4],cast});
    const plans = {};
    for (const [i,p] of state.players.entries()) {
      if (p.role === 'star' ? !shield : i >= shadows) continue;
      p.hand = [{id:110+i,type:p.role === 'star' ? 'starshield' : 'moonshadow'}];
      plans[p.role] = {card:110+i,target:'star'};
    }
    return {state,logs:game.resolveFortune(state,plans)};
  }
  const blocked = apply(true,2);
  assert.deepEqual(blocked.logs,['星位的「星盾」挡下 2 次「月影」。','运势揭晓，最终骰面为日 3、月 2、星 4。']);
  assert.equal(game.abilityOptions(blocked.state,'star').available,false);
  const unblocked = apply(false,1);
  assert.equal(unblocked.logs.length,1);
  assert.equal(game.abilityOptions(unblocked.state,'star').available,true);
  assert.equal(apply(true,0).logs.length,1);
  assert.deepEqual(apply(true,2,null).logs,blocked.logs);
});

test('each AI chooses its ability from its own information and publicly visible dice and scores', () => {
  const state = strategy({dice:[2,3,1],dark:[0,1,2]});
  for (const role of game.roles) {
    const own = state.players.find(p => p.role === role);
    const hidden = state.players.map(p => p===own ? p : new Proxy(p,{
      get(target,key) {
        if (['hand','tactic','tacticTarget','abilityActive','abilityTarget'].includes(key)) throw Error('opponent secret read');
        return target[key];
      }
    }));
    // Preserve the seeded game RNG; hide only the information under test.
    const original = state.players;
    try {
      state.players=hidden;
      const choice = game.ai(state,role,'strategy');
      assert.equal(choice.ability,true);
      if (role==='moon') assert.equal(choice.target,'star');
    } finally {state.players=original;}
  }
});
