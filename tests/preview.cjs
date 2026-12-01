const test = require('node:test');
const assert = require('node:assert/strict');
const preview = require('../web/preview-match.js');
const roles = ['sun', 'moon', 'star'];

function command(table, role, type, now, fields = {}) {
  const {round, phase} = table.view(role, now);
  return table.act(role, {round, phase, type, ...fields}, now);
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
      assert.equal(Boolean(end.result), round === 4);
    }
    assert.throws(() => command(table, 'star', 'next', now), {status:403});
    const next = command(table, 'sun', 'next', now);
    assert.equal(next.round, round === 4 ? 1 : round + 1);
    assert.deepEqual(next.dice, []);
  }
});

test('a card must belong to the acting seat and its private tactic stays hidden until combat reveal', t => {
  const shuffle = t.mock.method(Math, 'random', () => 0.5);
  const table = preview.create();
  shuffle.mock.restore();
  const now = command(table, 'sun', 'open', 1000).roll.endsAt;
  for (const role of roles) command(table, role, 'keep', now);
  const card = role => table.view(role, now).players.find(p => p.role === role).hand;
  const shield = card('sun').find(c => c.type === 'starshield').id;
  const shadow = card('moon').find(c => c.type === 'moonshadow').id;
  const originalSun = table.view('sun', now).faces.sun;
  assert.throws(() => command(table, 'moon', 'lock', now, {plan:{card:shield}}), {status:400});
  command(table, 'moon', 'lock', now, {plan:{card:shadow, target:'sun'}});
  const hidden = table.view('star', now);
  assert.equal(hidden.players[1].handCount, 2);
  assert.equal(hidden.players[0].die, originalSun);
  command(table, 'sun', 'lock', now, {plan:{card:shield}});
  command(table, 'star', 'lock', now);
  assert.equal(table.view('sun', now).players[0].die, originalSun);
  const tactic = card('sun').find(c => c.type === 'gloryseize');
  command(table, 'sun', 'lock', now, {plan:{card:tactic.id}});
  command(table, 'moon', 'lock', now);
  command(table, 'star', 'lock', now);
  assert.equal(table.view('sun', now).players[0].tactic, 'gloryseize');
  assert.ok(!('tactic' in table.view('star', now).players[0]));
  for (const role of roles) command(table, role, 'lock', now, {plan:{action:'defend'}});
  assert.equal(table.view('star', now).players[0].tactic, 'gloryseize');
});
