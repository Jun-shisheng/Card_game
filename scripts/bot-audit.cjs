// node scripts/bot-audit.cjs [output directory] [seeds per lineup] [first seed]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../web/engine.js');
const tray = require('../web/dice-table.js');
const {roles, characters} = engine;

function seeded(seed) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296;
}
function observe(state,seed,cache) {
  const living = engine.activeRoles(state);
  let previous = [], history = state.round + ':' + living.join('-');
  const throws = [];
  function roll(entries,target,step) {
    history += '/' + step + '-' + (target || '');
    if (!cache.has(history)) {
      const shotSeed = (Math.imul(seed,2654435761) ^ Math.imul(state.round,2246822519) ^ Math.imul(step,3266489917)) >>> 0;
      const {dice,values,changed} = tray.simulate(entries,{seed:shotSeed,previous,targetSeat:target});
      cache.set(history,{dice,values,changed,shotSeed});
    }
    const shot = cache.get(history);
    previous = shot.dice;
    throws.push({roller:entries.length===1?entries[0].seat:null,target,seed:shot.shotSeed,values:shot.values,tipped:shot.changed});
    return shot.values;
  }
  const opening = roll(living.map(seat => ({seat})),null,1);
  engine.applyOpeningFaces(state,opening);
  living.forEach(role => {
    const i = roles.indexOf(role);
    for (let attempt=0; attempt<2; attempt++) {
      const decision = engine.aiObservation(state,role);
      if (!decision.reroll) break;
      engine.applyReroll(state,role,decision.cardId,roll([{seat:role}],decision.target,2+i*2+attempt));
    }
  });
  engine.endObserve(state);
  return {opening,faces:throws.at(-1).values,throws};
}

function decide(state,phase) {
  const plans = {}, records = {};
  for (const role of engine.activeRoles(state)) {
    const p = state.players.find(seat => seat.role === role);
    const {plan,reason,reasonCode} = engine.aiDecision(state,p.role,phase);
    const card = p.hand.find(c => c.id === plan.card);
    const choice = phase==='combat' ? (plan.action==='attack'?'进攻':'防守') :
      plan.ability ? characters[p.character].ability : card ? engine.cards[card.type].name : '保留';
    const targeted = phase==='combat' ? plan.action==='attack' && !engine.combatOptions(state,p.role).double :
      engine.cards[card?.type]?.target === 'opponent';
    records[p.role] = {choice,target:targeted?plan.target:null,reason,reasonCode};
    plans[p.role] = plan;
  }
  return {plans,records};
}

function match(seed,lineup,id,cache) {
  const state = engine.create(seeded(seed),'standard',lineup);
  const rounds = [];
  while (!engine.result(state)) {
    if (state.round>=500) throw Error('Unfinished match '+id);
    engine.startRound(state,{physical:true});
    const dice = observe(state,seed,cache);
    const fortune = decide(state,'fortune');
    engine.resolveFortune(state,fortune.plans);
    const strategy = decide(state,'strategy');
    const living = engine.activeRoles(state);
    const seats = state.players.filter(p => living.includes(p.role)).map(p => {
      const option = engine.abilityOptions(state,p.role);
      return {role:p.role,character:p.character,dark:p.dark,light:p.light,die:p.die,
        canAbility:option.available,abilityReason:option.reason,usesAbility:!!strategy.plans[p.role].ability,
        fortune:fortune.records[p.role],strategy:strategy.records[p.role]};
    });
    engine.resolveStrategy(state,strategy.plans);
    const canAttack = living.filter(role=>engine.combatOptions(state,role).canAttack);
    const combat = decide(state,'combat');
    for (const seat of seats) seat.combat=combat.records[seat.role];
    engine.resolveCombat(state,combat.plans);
    rounds.push({round:state.round,...dice,seats,canAttack,allDefend:!state.lastHits.length,
      eliminated:state.eliminatedThisRound,remaining:engine.activeRoles(state),
      abilityOutcomes:state.abilityOutcomes,scoreChanges:state.scoreChanges,outcome:engine.result(state)});
  }
  return {id,seed,lineup,result:engine.result(state),rounds};
}

function run(count,firstSeed) {
  const games = [];
  const people = Object.keys(characters);
  for (let seed=firstSeed; seed<firstSeed+count; seed++) {
    const cache = new Map();
    for (const sun of people) for (const moon of people.filter(c=>c!==sun)) {
      const star = people.find(c=>c!==sun&&c!==moon);
      games.push(match(seed,{sun,moon,star},games.length+1,cache));
    }
  }
  return {schemaVersion:2,format:'standard',participants:'three-bots',seedsPerLineup:count,firstSeed,games};
}

if (require.main===module) {
  const dest=path.resolve(process.argv[2]||'dist/audit');
  const count=Number(process.argv[3]??24),first=Number(process.argv[4]??1);
  if (![count,first].every(Number.isSafeInteger)||count<1||first<0||first+count>4294967296)
    throw Error('Supply a positive seed count and a 32-bit seed range.');
  const data=run(count,first);
  fs.mkdirSync(dest,{recursive:true});
  fs.writeFileSync(path.join(dest,'三AI逐回合记录.json'),JSON.stringify(data));
  const renderReport=require('./bot-report.cjs');
  fs.writeFileSync(path.join(dest,'三AI复盘.html'),renderReport(data));
  console.log(data.games.length+' games, '+data.games.reduce((n,g)=>n+g.rounds.length,0)+' rounds.');
}
module.exports={run};
