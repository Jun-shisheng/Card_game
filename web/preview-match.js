/* One in-memory game drives the three personal pages in the development preview. */
(function (root, build) {
  if (typeof module === 'object' && module.exports) {
    module.exports = build(require('./engine.js'), require('./dice-table.js'));
  } else {
    root.PreviewMatch = build(root.AstralEngine, root.DiceTable);
  }
})(globalThis, function (engine, tray) {
  'use strict';
  const roles = engine.roles;
  const names = {sun:'日', moon:'月', star:'星'};
  const resolvers = {fortune:engine.resolveFortune, strategy:engine.resolveStrategy, combat:engine.resolveCombat};

  function requireThat(condition, message, status = 409) {
    if (!condition) throw Object.assign(new Error(message), {status});
  }

  function create(format = 'standard', lineup = null) {
    const characters = lineup && {...lineup};
    let game = engine.create(Math.random, format, characters);
    let stage, observer, plans, summary, dice, roll, log = [];
    let version = 0, throwId = 0;
    function note(lines) {
      for (const text of lines) log.push({round:game.round, text});
    }
    function newRound() {
      engine.startRound(game, {physical:true});
      stage = 'ready';
      observer = 0;
      plans = {};
      summary = [];
      dice = [];
      roll = null;
      note(['三席各自补牌，准备开骰。']);
    }
    newRound();

    function advanceObserver() {
      if (++observer === roles.length) {
        note(engine.endObserve(game));
        stage = 'fortune';
      }
    }
    function settle(now) {
      if (!roll || now < roll.endsAt) return;
      const {entries, replay} = roll;
      dice = replay.dice;
      stage = 'observe';
      if (entries.length === roles.length) {
        note(engine.applyOpeningFaces(game, replay.values));
      } else {
        const who = entries[0].seat;
        const options = engine.observeOptions(game, who);
        note(engine.applyReroll(game, who, options.free ? null : options.extraCardId, replay.values));
        if (!engine.observeOptions(game, who).extraCardId) advanceObserver();
      }
      roll = null;
      version++;
    }
    function launch(entries, targetSeat, time) {
      const replay = tray.recordThrow(entries, {previous:dice, targetSeat});
      // All three pages scrub this one recording from the same wall clock.
      const startedAt = time ?? Date.now();
      roll = {id:++throwId, entries, targetSeat, startedAt, endsAt:startedAt + Math.ceil(replay.time*1000), replay};
      stage = 'rolling';
    }
    function validatePlan(role, raw) {
      const p = game.players.find(seat => seat.role === role);
      if (stage === 'combat') {
        requireThat(!raw.ability, '人物本领需在战术阶段暗置。', 400);
        requireThat(raw.action === 'defend' || raw.action === 'attack', '请选择进攻或防御。', 400);
        const options = engine.combatOptions(game, role);
        requireThat(!options.mustAttack || raw.action === 'attack', '踏空已承诺进攻，请选择一名对手。', 400);
        if (raw.action === 'defend') return {action:'defend'};
        requireThat(options.canAttack, '本轮只能防御。', 400);
        requireThat(options.double || (roles.includes(raw.target) && raw.target !== role), '请选择一名对手。', 400);
        if (options.split && raw.split != null)
          requireThat(Number.isInteger(raw.split) && raw.split >= 1 && raw.split < p.die, '攻防分配的点数无效。', 400);
        return {action:'attack', target:raw.target, split:raw.split};
      }
      if (raw.ability) {
        requireThat(stage === 'strategy' && raw.ability === true && raw.card == null, '人物本领与战术牌只能选择一项。', 400);
        const option = engine.abilityOptions(game, role);
        requireThat(option.available, option.reason || '当前不能发动本领。', 400);
        if (option.needsTarget) {
          requireThat(roles.includes(raw.target) && raw.target !== role, '请选择另一席分杯。', 400);
          return {ability:true, target:raw.target};
        }
        return {ability:true};
      }
      if (raw.card == null) return {card:null};
      const card = p.hand.find(c => c.id === raw.card);
      requireThat(card && engine.cards[card.type].phase === stage, '本阶段不能使用这张手牌。', 400);
      if (card.type === 'darkflow' || card.type === 'moonshadow')
        requireThat(roles.includes(raw.target) && raw.target !== role, '这张牌需要指定一名对手。', 400);
      if (card.type === 'purify') requireThat(roles.includes(raw.target), '请选择净化目标。', 400);
      if (card.type === 'darkflow') requireThat(p.dark > 0, '当前没有可以转移的黑暗。', 400);
      if (card.type === 'splitlight') requireThat(p.die >= 2, '骰面至少为 2 才能使用分光。', 400);
      return {card:card.id, target:raw.target};
    }
    function lock(role, plan) {
      requireThat(Object.hasOwn(resolvers, stage), '当前阶段不能暗置行动。');
      requireThat(!Object.hasOwn(plans, role), '这个席位已经锁定。');
      plans[role] = validatePlan(role, plan || {});
      if (Object.keys(plans).length < roles.length) return;
      const lines = resolvers[stage](game, plans);
      if (stage === 'combat') summary = lines;
      note(lines);
      plans = {};
      stage = game.phase;
    }
    function act(role, command, now) {
      requireThat(roles.includes(role) && command, '席位或操作无效。', 400);
      settle(now ?? Date.now());
      requireThat(command.round === game.round && command.phase === stage, '牌桌已经进入下一步。');
      switch (command.type) {
        case 'open':
          requireThat(stage === 'ready', '目前不能开骰。');
          requireThat(role === 'sun', '等日位开骰。', 403);
          launch(roles.map(seat => ({seat})), null, now);
          break;
        case 'reroll':
        case 'keep': {
          requireThat(stage === 'observe', '目前不能选择重投。');
          requireThat(role === roles[observer], '还没有轮到这个席位。', 403);
          if (command.type === 'keep') {
            note([names[role] + '位保留当前骰面。']);
            advanceObserver();
          } else {
            requireThat(roles.includes(command.target) && command.target !== role, '请选择一名对手作为重投目标。', 400);
            const options = engine.observeOptions(game, role);
            requireThat(options.free || options.extraCardId != null, '本轮重投次数已用完。');
            launch([{seat:role}], command.target, now);
          }
          break;
        }
        case 'lock':
          lock(role, command.plan);
          break;
        case 'next':
          requireThat(stage === 'resolve', '请等待本轮结算。');
          requireThat(role === 'sun', '等日位开启下一轮。', 403);
          if (engine.result(game)) {
            game = engine.create(Math.random, format, characters);
            log = [];
          }
          newRound();
          break;
        default:
          requireThat(false, '未知的牌桌操作。', 400);
      }
      version++;
      return view(role, now ?? Date.now());
    }
    function view(role, now = Date.now()) {
      requireThat(roles.includes(role), '未知的玩家席位。', 400);
      settle(now);
      const players = game.players.map(p => {
        const info = {role:p.role, light:p.light, dark:p.dark, die:p.die, handCount:p.hand.length, observeRerolls:p.observeRerolls};
        if (p.role === role) info.hand = p.hand.map(c => ({...c}));
        if (p.role === role || stage === 'resolve') Object.assign(info, {tactic:p.tactic, tacticTarget:p.tacticTarget});
        if (p.character) {
          info.character = p.character;
          info.abilityUsed = p.abilityUsed;
          if (p.role === role || stage === 'resolve') {
            const ownPlan = stage === 'strategy' && plans[p.role];
            info.abilityActive = Boolean(p.abilityActive || ownPlan?.ability);
            info.abilityTarget = ownPlan?.ability ? ownPlan.target ?? null : p.abilityTarget;
            info.roundStartDark = p.roundStartDark;
          } else if (stage === 'combat' && p.tactic) {
            // A hidden card and a hidden ability leave the same public card count until reveal.
            info.handCount++;
          }
        }
        return info;
      });
      return {
        you:role, format, version, serverNow:now, seats:[...roles], round:game.round, phase:stage, stage,
        actor:stage === 'observe' ? roles[observer] : stage === 'ready' || stage === 'resolve' ? 'sun' : null,
        locked:Object.keys(plans), players, faces:Object.fromEntries(dice.map(d => [d.seat, d.value])),
        dice, roll, summary:[...summary], log:log.map(line => ({...line})),
        scoreChanges:stage === 'resolve' ? Object.fromEntries(roles.map(r => [r,{...game.scoreChanges[r]}])) : {},
        lastHits:game.lastHits.map(hit => ({...hit})), result:engine.result(game)
      };
    }
    return Object.freeze({view, act});
  }
  return Object.freeze({create});
});
