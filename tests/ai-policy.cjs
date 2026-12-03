const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../web/engine.js');

function fortune(dark=[0,0,0], rng=()=>.5) {
  const state = game.create(rng,'standard',{sun:'magician',moon:'fool',star:'temperance'});
  state.players.forEach((p,i)=>{p.dark=dark[i];});
  game.startRound(state,{physical:true});
  game.applyOpeningFaces(state,{sun:1,moon:3,star:4});
  game.endObserve(state);
  return state;
}

test('magician saves Skylight at one, invokes at strategy, fights at six and keeps the unused card',()=>{
  const s=fortune(), mage=s.players[0];
  mage.hand=[{type:'skylight',id:42}];
  const keep=game.aiDecision(s,'sun','fortune');
  assert.equal(keep.plan.card,null);
  assert.equal(keep.reasonCode,'preserve-skylight');
  game.resolveFortune(s,{sun:keep.plan});
  const invoke=game.aiDecision(s,'sun','strategy');
  assert.equal(invoke.reasonCode,'use-magician');
  game.resolveStrategy(s,{sun:invoke.plan});
  assert.equal(game.combatOptions(s,'sun').combatDie,6);
  assert.equal(mage.hand[0].id,42);
  // With the once-per-game charge already spent, the same card is useful again.
  const used=fortune();
  used.players[0].abilityUsed=true;
  used.players[0].hand=[{type:'skylight',id:42}];
  assert.equal(game.ai(used,'sun','fortune').card,42);
});

test('at three dark with three locked seats, self-purification beats flipping or another card in either hand order',()=>{
  for(const order of [['breakdark','purify'],['purify','breakdark']]){
    const s=fortune([3,2,2]),mage=s.players[0];
    mage.hand=order.map((type,id)=>({type,id}));
    game.resolveFortune(s,{});
    const save=game.aiDecision(s,'sun','strategy');
    assert.equal(save.reasonCode,'play-purify');
    assert.equal(save.plan.target,'sun');
    game.resolveStrategy(s,{sun:save.plan});
    const actions=Object.fromEntries(game.roles.map(r=>[r,game.aiDecision(s,r,'combat')]));
    assert.ok(Object.values(actions).every(d=>d.reasonCode==='forced-defense'));
    game.resolveCombat(s,Object.fromEntries(game.roles.map(r=>[r,actions[r].plan])));
    assert.equal(mage.dark,3);
    assert.equal(mage.abilityUsed,false);
    assert.equal(game.result(s),null);
  }
});

test('a magician planning to cleanse their own darkness can spend Skylight first',()=>{
  const s=fortune([3,2,2]);
  s.players[0].hand=[{type:'skylight',id:80},{type:'purify',id:81}];
  assert.equal(game.ai(s,'sun','fortune').card,80);
});

test('Breakdark opens a real attack in the all-locked risk case without reading other seats’ secrets',()=>{
  const s=fortune([3,2,2],()=>.99);
  const mage=s.players[0];
  mage.hand=[{type:'breakdark',id:10}];
  game.resolveFortune(s,{});
  game.resolveStrategy(s,{sun:game.ai(s,'sun','strategy')});
  assert.equal(mage.tactic,'breakdark');
  for(const [i,opponent] of s.players.entries()){
    if(i===0)continue;
    s.players[i]=new Proxy(opponent,{get(obj,key){
      if(['hand','abilityActive','abilityTarget','tactic','tacticTarget'].includes(key)) throw Error('Read secret '+key);
      return obj[key];
    }});
  }
  const choice=game.aiDecision(s,'sun','combat');
  assert.equal(choice.reasonCode,'attack');
  assert.equal(choice.plan.action,'attack');
});

test('AI distinguishes voluntary defense, a chance to eliminate a rival, and a forced defense',()=>{
  let calls=0;
  const s=fortune([0,0,0],()=>{calls++;return .99;});
  const before=calls;
  assert.equal(game.aiDecision(s,'sun','combat').reasonCode,'hold-defense');
  assert.equal(calls-before,1);
  s.players[0].die=6;
  s.players[1].dark=3;
  s.players[2].light=6;
  const finish=game.aiDecision(s,'sun','combat');
  assert.equal(finish.reasonCode,'attack');
  assert.equal(finish.plan.target,'moon');
  s.players[0].dark=2;
  assert.equal(game.aiDecision(s,'sun','combat').reasonCode,'forced-defense');
  assert.equal(calls-before,1);
});

test('Darkflow can send a third-dark rival out; Purify cannot be directed at another seat',()=>{
  const s=fortune([1,3,0]);
  const mage=s.players[0];
  mage.hand=[{type:'darkflow',id:90},{type:'purify',id:91}];
  game.resolveFortune(s,{});
  const move=game.aiDecision(s,'sun','strategy');
  assert.equal(move.reasonCode,'play-darkflow');
  assert.equal(move.plan.target,'moon');
  game.resolveStrategy(s,{sun:move.plan});
  game.resolveCombat(s,{sun:{action:'attack',target:'star'}});
  assert.deepEqual(s.eliminatedThisRound,['moon']);
  assert.equal(game.result(s),null);

  for (const target of [undefined,'sun','moon']) {
    const q=fortune([1,1,2]);
    q.players[0].hand=[{type:'purify',id:18}];
    game.resolveFortune(q,{});
    game.resolveStrategy(q,{sun:{card:18,target}});
    const legal=target!=='moon';
    assert.equal(q.players[0].tactic,legal ? 'purify' : null);
    assert.equal(q.players[0].hand.length,legal ? 0 : 1);
    game.resolveCombat(q,{});
    assert.equal(q.players[0].dark,legal ? 1 : 2);
    assert.equal(q.players[1].dark,2);
  }
});

test('policies use only living targets and safely skip eliminated actors or a sole survivor',()=>{
  const s=fortune([0,0,0],()=>.1);
  s.players[1].dark=4;
  s.players[1].die=6;
  for (const phase of ['fortune','strategy','combat'])
    assert.equal(game.aiDecision(s,'moon',phase).reasonCode,'inactive');
  assert.equal(game.aiObservation(s,'moon').reroll,false);
  s.players[0].die=6;
  assert.equal(game.aiDecision(s,'sun','combat').plan.target,'star');
  assert.equal(game.aiObservation(s,'sun').target,'star');
  s.players[2].dark=4;
  assert.equal(game.aiDecision(s,'sun','combat').reasonCode,'inactive');
  assert.deepEqual(game.aiObservation(s,'sun'),{reroll:false,target:null,cardId:null});
});

test('physical observation uses public dice and takes a paid reroll only when the own die is low',()=>{
  const s=fortune();
  s.phase='observe';
  game.applyOpeningFaces(s,{sun:4,moon:5,star:3});
  const sun=s.players[0];
  sun.hand=[{type:'reroll',id:11}];
  assert.deepEqual(game.aiObservation(s,'sun'),{reroll:true,target:'moon',cardId:null});
  game.applyReroll(s,'sun',null,{sun:4,moon:3,star:6});
  assert.deepEqual(game.aiObservation(s,'sun'),{reroll:false,target:'star',cardId:11});
  sun.die=2;
  const paid=game.aiObservation(s,'sun');
  assert.deepEqual(paid,{reroll:true,target:'star',cardId:11});
  game.applyReroll(s,'sun',paid.cardId,{sun:1,star:5});
  assert.equal(game.aiObservation(s,'sun').reroll,false);
});

test('saving an available ability records the actual condition or commitment choice',()=>{
  const s=fortune([0,0,0],()=>.99);
  game.resolveFortune(s,{});
  for(const p of s.players)p.hand=[];
  s.players[0].die=3;
  assert.match(game.aiDecision(s,'sun','strategy').reason,/3 翻为 4/);
  s.players[2].die=3;
  s.players[0].die=2;
  assert.match(game.aiDecision(s,'star','strategy').reason,/保留.*持衡/);
  const fool=s.players[1];
  assert.match(game.aiDecision(s,'moon','strategy').reason,/未承诺单攻/);
  fool.die=6;
  assert.match(game.aiDecision(s,'moon','strategy').reason,/6 点/);
  s.players[0].die=3;
  assert.equal(game.aiDecision(s,'star','strategy').reasonCode,'use-temperance');
  game.resolveStrategy(s,{star:{ability:true}});
  const hold=game.aiDecision(s,'star','combat');
  assert.equal(hold.plan.action,'defend');
  assert.match(hold.reason,/持衡.*自身防值/);
});

test('Temperance saves its one charge if the extra defense cannot block or an attack could finish a seat',()=>{
  const s=fortune();
  game.resolveFortune(s,{});
  const [sun,moon,star]=s.players;
  star.hand=[];
  star.die=1;
  sun.die=6;
  moon.dark=2;
  assert.equal(game.aiDecision(s,'star','strategy').reasonCode,'save-temperance');

  star.die=3;
  sun.die=1;
  sun.dark=3;
  moon.die=5;
  moon.dark=0;
  const keep=game.aiDecision(s,'star','strategy');
  assert.equal(keep.reasonCode,'save-temperance');
  assert.match(keep.reason,/进攻日位.*出局/);
  game.resolveStrategy(s,{star:keep.plan});
  const strike=game.aiDecision(s,'star','combat');
  assert.equal(strike.plan.action,'attack');
  assert.equal(strike.plan.target,'sun');
});
