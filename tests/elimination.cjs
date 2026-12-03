const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../web/engine.js');

function table(dark, light = [0,0,0]) {
  const s = game.create(() => .5);
  game.startRound(s);
  s.players.forEach((p,i) => Object.assign(p,{dark:dark[i],light:light[i],die:2}));
  s.phase = 'combat';
  return s;
}

test('one seat hits four, the others keep their own totals and continue playing', () => {
  const s = table([3,0,1],[5,1,2]);
  // Moon attacks Sun with 5 versus 2. Star was outside the exchange.
  s.players[1].die = 5;
  game.resolveCombat(s,{moon:{action:'attack',target:'sun'}});
  assert.deepEqual(s.eliminatedThisRound,['sun']);
  assert.equal(game.result(s),null);
  assert.deepEqual(s.players.map(p => [p.light,p.dark]),[[5,4],[3,0],[2,1]]);
  const hands = s.players.map(p => p.hand.slice());
  assert.deepEqual(game.activeRoles(s),['moon','star']);
  game.startRound(s,{physical:true});
  assert.deepEqual(s.players[0].hand,hands[0]);
  for (let i=1;i<=2;i++) assert.deepEqual(s.players[i].hand.slice(0,2),hands[i]);
  assert.deepEqual(game.applyOpeningFaces(s,{sun:6}),[]);
  game.applyOpeningFaces(s,{moon:3,star:4});
  assert.deepEqual(game.observeOptions(s,'sun'),{free:false,extraCardId:null});
  assert.equal(game.observeOptions(s,'star').free,true);
  assert.equal(game.applyReroll(s,'sun',null,{sun:4}).length,0);
  game.endObserve(s);
  const retired = {id:51,type:'skylight'}, hostile = {id:52,type:'moonshadow'};
  s.players[0].hand.push(retired);
  s.players[1].hand.push(hostile);
  game.resolveFortune(s,{sun:{card:51},moon:{card:52,target:'sun'}});
  assert.ok(s.players[0].hand.includes(retired) && s.players[1].hand.includes(hostile));
  assert.equal(s.players[0].die,0);
  game.resolveStrategy(s,{});
  game.resolveCombat(s,{sun:{action:'attack',target:'moon'},moon:{action:'attack',target:'sun'}});
  assert.deepEqual(s.lastHits,[]);
  assert.deepEqual(s.scoreChanges,{sun:{light:0,dark:0},moon:{light:0,dark:1},star:{light:0,dark:1}});
  assert.deepEqual(s.eliminatedThisRound,[]);
});

test('only living seats can win, including simultaneous elimination and victory thresholds', () => {
  const s = table([3,3,0]);
  game.resolveCombat(s,{});
  assert.deepEqual(s.eliminatedThisRound,['sun','moon']);
  assert.deepEqual(game.result(s),{type:'win',roles:['star']});

  const duel = table([4,3,3],[7,0,0]);
  game.resolveCombat(duel,{});
  assert.deepEqual(duel.eliminatedThisRound,['moon','star']);
  assert.deepEqual(game.result(duel),{type:'loss',roles:['sun','moon','star']});
  assert.equal(game.startRound(duel).length,0);

  const race = table([1,0,0],[6,6,0]);
  // Two attacks breach one another, while Darkflow adds the extra darkness to Sun.
  race.players[0].dark = 2;
  race.players[0].tactic = 'breakdark';
  Object.assign(race.players[2],{dark:1,tactic:'darkflow',tacticTarget:'sun'});
  game.resolveCombat(race,{sun:{action:'attack',target:'moon'},moon:{action:'attack',target:'sun'}});
  assert.deepEqual(race.players.slice(0,2).map(p => [p.light,p.dark]),[[7,4],[7,1]]);
  assert.deepEqual(game.result(race),{type:'win',roles:['moon']});
});

test('Double Star strikes each remaining opponent once, without splitting against an empty seat', () => {
  const s = table([0,4,0]);
  s.players[0].tactic = 'doublestar';
  game.resolveCombat(s,{sun:{action:'attack'}});
  assert.deepEqual(s.lastHits,[{attacker:'sun',target:'star',attack:4,defense:3,broke:true}]);
});
