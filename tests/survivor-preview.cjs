const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../web/engine.js');
const preview = require('../web/preview-match.js');

test('Sun is eliminated at four darkness and observes a full Moon–Star round, including private locks and rerolls', t => {
  const create = engine.create;
  const seeded = t.mock.method(engine,'create',(...args) => {
    const game = create(...args);
    game.players[0].dark=3;
    for (const type of ['moonshadow','purify']) {
      const index = game.deck.findIndex(card=>card.type===type);
      game.players[1].hand.push(...game.deck.splice(index,1));
    }
    return game;
  });
  const match = preview.create();
  seeded.mock.restore();
  let now = 1000;
  function act(seat, type, fields={}) {
    const {round,phase} = match.view(seat,now);
    return match.act(seat,{round,phase,type,...fields},now);
  }
  function lock(seat,plan={}) { return act(seat,'lock',{plan}); }
  now = act('sun','open').roll.endsAt;
  for (const seat of engine.roles) act(seat,'keep');
  for (const phase of ['fortune','strategy','combat']) {
    for (const seat of engine.roles) lock(seat, phase==='combat'?{action:'defend'}:{});
  }
  const out = match.view('sun',now);
  assert.deepEqual(out.eliminatedThisRound,['sun']);
  assert.deepEqual(out.activeRoles,['moon','star']);
  assert.equal(out.result,null);
  assert.equal(out.actor,'moon');
  assert.throws(()=>act('sun','next'),{status:403});
  const next = act('moon','next');
  assert.equal(next.round,2);
  assert.equal(next.players[0].handCount,out.players[0].handCount);
  assert.equal(next.players[0].die,0);
  assert.throws(()=>act('sun','open'),{status:403});
  const opening = act('moon','open').roll;
  assert.deepEqual(opening.entries.map(e=>e.seat),next.activeRoles);
  now = opening.endsAt;
  const watching = match.view('sun',now);
  assert.deepEqual(Object.keys(watching.faces).sort(),['moon','star']);
  assert.equal(watching.actor,'moon');
  assert.throws(()=>act('sun','keep'),{status:403});
  assert.throws(()=>act('moon','reroll',{target:'sun'}),{status:400});
  const reroll = act('moon','reroll',{target:'star'}).roll;
  assert.deepEqual(reroll.replay.previous.map(d=>d.seat).sort(),['moon','star']);
  now = reroll.endsAt;
  if (match.view('moon',now).actor==='moon') act('moon','keep');
  act('star','keep');
  const moon = match.view('moon',now).players[1];
  const id = type => moon.hand.find(c=>c.type===type).id;
  assert.throws(()=>lock('sun'),{status:403});
  assert.throws(()=>lock('moon',{card:id('moonshadow'),target:'sun'}),{status:400});
  lock('moon',{card:id('moonshadow'),target:'star'});
  assert.equal(match.view('sun',now).phase,'fortune');
  lock('star');
  assert.equal(match.view('sun',now).phase,'strategy');
  assert.throws(()=>lock('moon',{card:id('purify'),target:'star'}),{status:400});
  lock('moon',{card:id('purify')}); lock('star');
  assert.throws(()=>lock('star',{action:'attack',target:'sun'}),{status:400});
  lock('star',{action:'attack',target:'moon'}); lock('moon',{action:'defend'});
  const settled = match.view('sun',now);
  assert.equal(settled.phase,'resolve');
  assert.deepEqual(settled.scoreChanges.sun,{light:0,dark:0});
  assert.equal(settled.players[0].dark,4);
  assert.deepEqual(settled.activeRoles,['moon','star']);
  assert.equal(settled.players[0].eliminated,true);
  assert.ok(!('hand' in settled.players[1]));
  assert.deepEqual(settled.lastHits.map(h=>[h.attacker,h.target]),[['star','moon']]);
});
