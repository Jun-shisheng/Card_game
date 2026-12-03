const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../web/engine.js');

const expanded = ['orbit','wane','allin','thorn','levy','echo'];

function position(faces, lineup) {
  const s = game.create(() => .5,'standard',lineup);
  game.startRound(s,{physical:true});
  for (const p of s.players) s.deck.push(...p.hand.splice(0));
  game.applyOpeningFaces(s,{sun:faces[0],moon:faces[1],star:faces[2]});
  game.endObserve(s);
  return s;
}
function deal(s, role, type, target) {
  const index = s.deck.findIndex(c => c.type === type);
  assert.notEqual(index,-1);
  const [card] = s.deck.splice(index,1);
  s.players.find(p => p.role === role).hand.push(card);
  return {card:card.id,target};
}
function setTactics(s, plans) {
  game.resolveFortune(s,{});
  game.resolveStrategy(s,plans);
}
const attack = target => ({action:'attack',target});

test('the 17-card catalog adds two physical copies of each new design', () => {
  const s = game.create();
  assert.equal(s.deck.length,53);
  assert.equal(Object.keys(game.cards).length,17);
  for (const key of expanded) assert.equal(s.deck.filter(c => c.type === key).length,2);
});

test('Orbit and Wane use raw faces, stack simultaneously, and reveal only type, actor and effective target', () => {
  for (let face = 1; face <= 6; face++) {
    const s = position([face,3,4]);
    game.resolveFortune(s,{
      sun:deal(s,'sun','orbit','moon'),
      moon:deal(s,'moon','wane','sun'),
      star:deal(s,'star','moonshadow','sun')
    });
    const orbit = [3,4,4,4,4,4][face-1];
    assert.equal(s.players[0].die,Math.max(1,orbit-1-(face>=5?2:0)));
    assert.deepEqual(s.fortuneReveals,[
      {role:'sun',target:'sun',type:'orbit'},
      {role:'moon',target:'sun',type:'wane'},
      {role:'star',target:'sun',type:'moonshadow'}
    ]);
    game.resolveStrategy(s,{});
    game.resolveCombat(s,{});
    game.startRound(s);
    assert.deepEqual(s.fortuneReveals,[]);
  }
  const s = position([6,2,2]);
  const lines = game.resolveFortune(s,{
    sun:deal(s,'sun','starshield'),
    moon:deal(s,'moon','wane','sun'),
    star:deal(s,'star','moonshadow','sun')
  });
  assert.equal(s.players[0].die,6);
  assert.ok(lines.some(line => line.includes('挡下 1 次「蚀峰」')));
  assert.ok(lines.some(line => line.includes('挡下 1 次「月影」')));
});

test('Wane cannot target a retired seat, and a modified 4 never becomes a valid raw peak', () => {
  const s = position([4,1,6]);
  s.players[2].dark = 4;
  game.resolveFortune(s,{sun:deal(s,'sun','skylight'),moon:deal(s,'moon','wane','star')});
  assert.equal(s.players[1].hand[0].type,'wane');
  assert.deepEqual(s.fortuneReveals,[{role:'sun',target:'sun',type:'skylight'}]);
  const next = position([4,1,6]);
  const lines = game.resolveFortune(next,{sun:deal(next,'sun','skylight'),moon:deal(next,'moon','wane','sun')});
  assert.equal(next.players[0].die,5);
  assert.ok(lines.some(line => line.includes('未触发')));
});

test('All In raises attack, and its blocked penalty stacks with only the first block by Crown of Thorns', () => {
  const s = position([1,6,5]);
  setTactics(s,{sun:deal(s,'sun','allin','moon'),moon:deal(s,'moon','thorn','star')});
  assert.equal(s.players[0].tacticTarget,null);
  assert.equal(game.combatOptions(s,'sun').attack,5);
  // Star's 6 attack is second and the remaining defense is only 3.
  game.resolveCombat(s,{sun:attack('moon'),star:attack('moon')});
  assert.deepEqual(s.players.map(p => p.dark),[3,1,0]);
  const stack = position([1,6,1]);
  setTactics(stack,{moon:deal(stack,'moon','thorn')});
  game.resolveCombat(stack,{sun:attack('moon'),star:attack('moon')});
  assert.deepEqual(stack.lastHits.map(h => h.attacker),['star','sun']);
  assert.deepEqual(stack.players.map(p => p.dark),[1,0,2]);
});

test('Levy compares pre-combat light and denies a point, including when two attackers hit the same leader', () => {
  const s = position([4,3,5]);
  s.players[1].light = 1;
  setTactics(s,{sun:deal(s,'sun','levy'),star:deal(s,'star','levy')});
  game.resolveCombat(s,{sun:attack('moon'),moon:attack('sun'),star:attack('moon')});
  assert.deepEqual(s.players.map(p => p.light),[2,1,2]);
  const equal = position([4,3,2]);
  equal.players[0].light = equal.players[1].light = 3;
  setTactics(equal,{sun:deal(equal,'sun','levy')});
  game.resolveCombat(equal,{sun:attack('moon')});
  assert.deepEqual(equal.players.map(p => p.light),[5,3,0]);
});

test('Echo draws at most once and only for a surviving defender who was attacked', () => {
  function run(dark,plans,holding=0) {
    const s=position([6,2,5]);
    s.players[1].dark=dark;
    setTactics(s,{moon:deal(s,'moon','echo')});
    for(let i=0;i<holding;i++) s.players[1].hand.push(s.deck.pop());
    const lines=game.resolveCombat(s,plans);
    return {cards:s.players[1].hand.length,lines};
  }
  assert.equal(run(0,{sun:attack('moon'),star:attack('moon')}).cards,1);
  assert.equal(run(3,{sun:attack('moon')}).cards,0);
  assert.equal(run(0,{sun:attack('star')}).cards,0);
  assert.equal(run(0,{moon:attack('star'),star:attack('moon')}).cards,0);
  assert.equal(run(0,{sun:attack('moon')},5).cards,5);
});

test('AI uses all six cards in appropriate public positions and acts consistently with each tactic', () => {
  const cases = [
    ['orbit','sun',[1,3,3]], ['wane','moon',[4,2,5]],
    ['allin','sun',[2,3,4]], ['thorn','moon',[2,4,3]],
    ['levy','sun',[5,2,3]], ['echo','moon',[4,2,3]]
  ];
  for (const [type,role,faces] of cases) {
    const s = position(faces);
    const phase = game.cards[type].phase;
    if (phase === 'strategy') game.resolveFortune(s,{});
    if (type === 'levy') s.players[1].light=4;
    const card = deal(s,role,type);
    const selected = game.aiDecision(s,role,phase);
    assert.equal(selected.plan.card,card.card,type);
    if (type === 'wane') assert.equal(selected.plan.target,'star');
    if (phase === 'strategy') {
      game.resolveStrategy(s,{[role]:selected.plan});
      const combat=game.aiDecision(s,role,'combat');
      assert.equal(combat.plan.action,['allin','levy'].includes(type)?'attack':'defend',type);
      if (type === 'levy') assert.equal(combat.plan.target,'moon');
    }
  }
});
