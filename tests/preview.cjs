const test = require('node:test');
const assert = require('node:assert/strict');
const preview = require('../web/preview-match.js');
const engine = require('../web/engine.js');
const roles = ['sun', 'moon', 'star'];

function command(table, role, type, now, fields = {}) {
  const {round, phase} = table.view(role, now);
  return table.act(role, {round, phase, type, ...fields}, now);
}

function setOpeningHands(t, sunCards, moonCards) {
  const create = engine.create;
  t.mock.method(engine,'create',(...args) => {
    const game = create(...args);
    const opening = [...sunCards,...moonCards].map(type => {
      const index = game.deck.findIndex(c => c.type === type);
      assert.ok(index >= 0);
      return game.deck.splice(index,1)[0];
    });
    game.deck.push(...opening.reverse());
    return game;
  });
}

test('three private seats share one physical throw and take turns against the same settled dice', () => {
  const table = preview.create();
  const now = 1000;
  for (const role of roles) {
    const view = table.view(role, now);
    assert.equal(view.round, 1);
    for (const player of view.players) {
      assert.equal(player.handCount, 2);
      assert.equal('hand' in player, player.role === role);
    }
  }
  assert.throws(() => command(table, 'moon', 'open', now), {status:403});
  const opening = command(table, 'sun', 'open', now).roll;
  assert.equal(opening.replay.windupMs, 450);
  assert.equal(opening.endsAt, opening.startedAt + 450 + Math.ceil(opening.replay.time*1000));
  for (const role of roles) {
    const view = table.view(role, opening.endsAt - 1);
    assert.equal(view.roll.replay, opening.replay);
    assert.deepEqual(view.faces, {});
    assert.equal(view.stage, 'rolling');
  }
  const observed = table.view('sun', opening.endsAt);
  assert.equal(observed.actor, 'sun');
  assert.deepEqual(observed.faces, opening.replay.values);
  assert.throws(() => command(table, 'star', 'keep', opening.endsAt), {status:403});
  assert.throws(() => command(table, 'sun', 'reroll', opening.endsAt, {target:'sun'}), {status:400});
  const reroll = command(table, 'sun', 'reroll', opening.endsAt, {target:'moon'}).roll;
  assert.equal(reroll.replay.windupMs, 350);
  assert.equal(reroll.endsAt, reroll.startedAt + 350 + Math.ceil(reroll.replay.time*1000));
  assert.deepEqual(reroll.replay.beforeCast, observed.dice);
  assert.deepEqual(reroll.replay.previous, observed.dice.map(({seat,value}) => ({seat,value})));
  for (const role of roles) assert.deepEqual(table.view(role, reroll.endsAt).faces, reroll.replay.values);
  const after = table.view('sun', reroll.endsAt);
  assert.equal(after.players[0].observeRerolls, 1);
  assert.equal(after.actor, after.players[0].hand.some(c => c.type === 'reroll') ? 'sun' : 'moon');
});

test('private locks reveal together, combat and subsequent rounds stay consistent for every seat', () => {
  const table = preview.create('classic');
  let now = 1000;
  for (let round = 1; round <= 4; round++) {
    now = command(table, 'sun', 'open', now).roll.endsAt;
    for (const role of roles) command(table, role, 'keep', now);
    for (const phase of ['fortune', 'strategy', 'combat']) {
      for (const role of roles) {
        const before = table.view(role, now);
        assert.equal(before.stage, phase);
        assert.equal(before.round, round);
        const plan = phase === 'combat' ? {action:'defend'} : {card:null};
        const updated = command(table, role, 'lock', now, {plan});
        if (role !== 'star') {
          assert.equal(updated.stage, phase);
          assert.ok(updated.locked.includes(role));
          assert.throws(() => command(table, role, 'lock', now, {plan}), {status:409});
          const other = table.view('star', now);
          assert.ok(!('plans' in other));
          assert.ok(!('tactic' in other.players[0]));
        }
      }
    }
    for (const role of roles) {
      const end = table.view(role, now);
      assert.equal(end.stage, 'resolve');
      assert.ok(end.players.every(p => p.dark === round));
      assert.deepEqual(end.scoreChanges[role], {light:0, dark:1});
      assert.equal(Boolean(end.result), round === 4);
    }
    assert.throws(() => command(table, 'star', 'next', now), {status:403});
    const next = command(table, 'sun', 'next', now);
    assert.deepEqual(next.scoreChanges, {});
    assert.equal(next.round, round === 4 ? 1 : round + 1);
    assert.deepEqual(next.dice, []);
  }
});

test('a card must belong to the acting seat and its private tactic stays hidden until combat reveal', t => {
  setOpeningHands(t,['starshield','gloryseize'],['wane','shatter']);
  const shuffle = t.mock.method(Math, 'random', () => 0.5);
  const table = preview.create();
  shuffle.mock.restore();
  const now = command(table, 'sun', 'open', 1000).roll.endsAt;
  for (const role of roles) command(table, role, 'keep', now);
  const card = role => table.view(role, now).players.find(p => p.role === role).hand;
  const shield = card('sun').find(c => c.type === 'starshield').id;
  const wane = card('moon').find(c => c.type === 'wane').id;
  const originalSun = table.view('sun', now).faces.sun;
  assert.throws(() => command(table, 'moon', 'lock', now, {plan:{card:shield}}), {status:400});
  assert.throws(() => command(table, 'moon', 'lock', now, {plan:{card:wane,target:'moon'}}), {status:400});
  command(table, 'moon', 'lock', now, {plan:{card:wane, target:'sun'}});
  const hidden = table.view('star', now);
  assert.equal(hidden.players[1].handCount, 2);
  assert.equal(hidden.players[0].die, originalSun);
  assert.deepEqual(hidden.fortuneReveals,[]);
  command(table, 'sun', 'lock', now, {plan:{card:shield}});
  command(table, 'star', 'lock', now);
  for (const role of roles) assert.deepEqual(table.view(role,now).fortuneReveals,[
    {role:'sun',type:'starshield',target:'sun'}, {role:'moon',type:'wane',target:'sun'}
  ]);
  assert.equal(table.view('sun', now).players[0].die, originalSun);
  const tactic = card('sun').find(c => c.type === 'gloryseize');
  command(table, 'sun', 'lock', now, {plan:{card:tactic.id}});
  command(table, 'moon', 'lock', now);
  command(table, 'star', 'lock', now);
  assert.equal(table.view('sun', now).players[0].tactic, 'gloryseize');
  assert.ok(!('tactic' in table.view('star', now).players[0]));
  assert.equal(table.view('star',now).players[0].handCount,1);
  for (const role of roles) command(table, role, 'lock', now, {plan:{action:'defend'}});
  assert.equal(table.view('star', now).players[0].tactic, 'gloryseize');
});

test('character declarations and strategy cards have indistinguishable public views until combat reveal', t => {
  t.mock.method(Math, 'random', () => .5);
  setOpeningHands(t,['starshield','gloryseize'],['moonshadow','shatter']);
  const cast = {sun:'temperance', moon:'magician', star:'fool'};
  function prepare() {
    const table = preview.create('standard', cast);
    const now = command(table, 'sun', 'open', 1000).roll.endsAt;
    for (const role of roles) command(table, role, 'keep', now);
    const shadow = table.view('moon',now).players[1].hand.find(c=>c.type==='moonshadow');
    for (const role of roles) {
      const plan = role==='moon' ? {card:shadow.id,target:'sun'} : {};
      command(table,role,'lock',now,{plan});
    }
    return {table, now};
  }
  const {table, now} = prepare(), {table:passes} = prepare();
  const tactic = table.view('moon', now).players[1].hand.find(c => c.type === 'shatter');
  assert.ok(tactic);
  assert.throws(() => command(table, 'moon', 'lock', now, {plan:{card:tactic.id, ability:true}}), {status:400});
  assert.throws(() => command(table, 'sun', 'lock', now, {plan:{ability:true,target:'sun'}}), {status:400});
  assert.throws(() => command(table, 'sun', 'lock', now, {plan:{ability:true,target:'star'}}), {status:400});
  command(table, 'sun', 'lock', now, {plan:{ability:true}});
  command(passes, 'sun', 'lock', now);
  assert.equal(table.view('sun',now).players[0].abilityTarget, null);
  assert.deepEqual(table.view('moon',now),passes.view('moon',now));
  command(table,'star','lock',now,{plan:{ability:true}});
  command(passes,'star','lock',now,{plan:{ability:true}});
  command(table,'moon','lock',now,{plan:{card:tactic.id}});
  command(passes,'moon','lock',now);
  assert.deepEqual(table.view('star',now),passes.view('star',now));
  assert.equal(table.view('sun',now).players[0].abilityActive,true);
  assert.equal(table.view('sun',now).players[2].abilityUsed,false);
  for (const role of roles) assert.deepEqual(table.view(role,now).abilityOutcomes,[]);
  assert.throws(() => command(table,'star','lock',now,{plan:{action:'defend'}}), {status:400});
  command(table,'star','lock',now,{plan:{action:'attack',target:'moon'}});
  for (const role of ['sun','moon']) command(table,role,'lock',now,{plan:{action:'defend'}});
  for (const role of roles) {
    const view = table.view(role,now);
    assert.equal(view.stage,'resolve');
    assert.equal(view.players[0].abilityTarget,null);
    assert.equal(view.players[0].abilityUsed,true);
    assert.equal(view.players[2].abilityUsed,true);
    assert.equal(view.players[1].tactic,'shatter');
    assert.equal(view.players[1].handCount,0);
    assert.deepEqual(view.abilityOutcomes,table.view('sun',now).abilityOutcomes);
    assert.deepEqual(view.abilityOutcomes.map(o=>o.character),['temperance','fool']);
  }
});

test('a completed local character match restarts with its selected cast and fresh charges', t => {
  t.mock.method(Math,'random',()=>.5);
  const cast = {sun:'magician',moon:'temperance',star:'fool'};
  const table = preview.create('standard', cast);
  let now = 1000;
  for (let round = 1; round <= 4; round++) {
    now = command(table,'sun','open',now).roll.endsAt;
    for (const role of roles) command(table,role,'keep',now);
    for (const role of roles) command(table,role,'lock',now);
    for (const role of roles) {
      const plan = round === 1 && role === 'moon' ? {ability:true} : {};
      command(table,role,'lock',now,{plan});
    }
    for (const role of roles) command(table,role,'lock',now,{plan:{action:'defend'}});
    assert.equal(table.view('sun',now).players[1].abilityUsed,true);
    const next = command(table,'sun','next',now);
    assert.deepEqual(next.players.map(p=>p.character),roles.map(role=>cast[role]));
    assert.equal(next.players[1].abilityUsed,round !== 4);
  }
});
